use std::{
    fs,
    path::{Path, PathBuf},
};

use rusqlite::{params, Connection, OpenFlags, OptionalExtension};
use serde::Serialize;

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Reference {
    pub id: i64,
    pub name: String,
    pub ref_text: String,
    pub format: String,
}

pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    let conn = Connection::open(path)?;
    migrate(&conn)?;
    crate::generations::migrate(&conn)?;
    crate::projects::migrate(&conn)?;
    crate::favorites::migrate(&conn)?;
    Ok(conn)
}

fn migrate(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS reference (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            name       TEXT NOT NULL,
            ref_text   TEXT NOT NULL,
            format     TEXT NOT NULL CHECK (format IN ('wav', 'mp3')),
            audio      BLOB NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )",
    )
}

fn audio_format(path: &Path) -> Result<String, String> {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .map(str::to_ascii_lowercase)
        .as_deref()
    {
        Some(ext @ ("wav" | "mp3")) => Ok(ext.to_string()),
        _ => Err("El audio debe ser .wav o .mp3".into()),
    }
}

fn validate<'a>(name: &'a str, ref_text: &'a str) -> Result<(&'a str, &'a str), String> {
    let (name, ref_text) = (name.trim(), ref_text.trim());
    if name.is_empty() || ref_text.is_empty() {
        return Err("El nombre y la transcripción son obligatorios".into());
    }
    Ok((name, ref_text))
}

fn read_audio(source: &Path) -> Result<(String, Vec<u8>), String> {
    let format = audio_format(source)?;
    let audio = fs::read(source).map_err(|e| format!("No se pudo leer {}: {e}", source.display()))?;
    Ok((format, audio))
}

pub fn add(conn: &Connection, name: &str, ref_text: &str, source: &Path) -> Result<Reference, String> {
    let (name, ref_text) = validate(name, ref_text)?;
    let (format, audio) = read_audio(source)?;
    conn.execute(
        "INSERT INTO reference (name, ref_text, format, audio) VALUES (?1, ?2, ?3, ?4)",
        params![name, ref_text, format, audio],
    )
    .map_err(|e| e.to_string())?;
    Ok(Reference { id: conn.last_insert_rowid(), name: name.into(), ref_text: ref_text.into(), format })
}

/// Renames and/or re-transcribes a voice; `source` replaces its audio, `None` keeps it.
pub fn update(
    conn: &Connection,
    id: i64,
    name: &str,
    ref_text: &str,
    source: Option<&Path>,
) -> Result<Reference, String> {
    let (name, ref_text) = validate(name, ref_text)?;
    let changed = match source {
        Some(src) => {
            let (format, audio) = read_audio(src)?;
            conn.execute(
                "UPDATE reference SET name = ?1, ref_text = ?2, format = ?3, audio = ?4 WHERE id = ?5",
                params![name, ref_text, format, audio, id],
            )
        }
        None => conn.execute(
            "UPDATE reference SET name = ?1, ref_text = ?2 WHERE id = ?3",
            params![name, ref_text, id],
        ),
    }
    .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err(format!("Referencia {id} no encontrada"));
    }
    conn.query_row("SELECT id, name, ref_text, format FROM reference WHERE id = ?1", [id], |r| {
        Ok(Reference { id: r.get(0)?, name: r.get(1)?, ref_text: r.get(2)?, format: r.get(3)? })
    })
    .map_err(|e| e.to_string())
}

pub fn audio(conn: &Connection, id: i64) -> Result<Vec<u8>, String> {
    conn.query_row("SELECT audio FROM reference WHERE id = ?1", [id], |r| r.get(0))
        .map_err(|e| format!("Referencia {id} no encontrada: {e}"))
}

/// Stores an edited (e.g. trimmed) audio produced by the UI, always WAV.
pub fn replace_audio(conn: &Connection, id: i64, wav: &[u8]) -> Result<(), String> {
    if !wav.starts_with(b"RIFF") {
        return Err("El audio editado debe ser WAV".into());
    }
    let changed = conn
        .execute("UPDATE reference SET format = 'wav', audio = ?1 WHERE id = ?2", params![wav, id])
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err(format!("Referencia {id} no encontrada"));
    }
    Ok(())
}

pub fn list(conn: &Connection) -> Result<Vec<Reference>, String> {
    let mut stmt = conn
        .prepare("SELECT id, name, ref_text, format FROM reference ORDER BY name COLLATE NOCASE")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(Reference { id: r.get(0)?, name: r.get(1)?, ref_text: r.get(2)?, format: r.get(3)? })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<_, _>>().map_err(|e| e.to_string())
}

pub fn delete(conn: &Connection, id: i64) -> Result<(), String> {
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM reference WHERE id = ?1", [id]).map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM favorite_seed WHERE voice = ?1", [crate::favorites::ref_voice(id)])
        .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}

/// The TTS server reads `ref_audio` from disk, so the BLOB is written to `dir` and its path returned.
pub fn export_audio(conn: &Connection, id: i64, dir: &Path) -> Result<PathBuf, String> {
    let (format, audio): (String, Vec<u8>) = conn
        .query_row("SELECT format, audio FROM reference WHERE id = ?1", [id], |r| Ok((r.get(0)?, r.get(1)?)))
        .map_err(|e| format!("Referencia {id} no encontrada: {e}"))?;
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let path = dir.join(format!("ref-{id}.{format}"));
    fs::write(&path, audio).map_err(|e| e.to_string())?;
    Ok(path)
}

#[derive(Debug, Serialize, PartialEq)]
pub struct ImportSummary {
    pub imported: usize,
    pub skipped: usize,
}

type Row = (i64, String, String, String, Vec<u8>);
/// (reference id, seed, label, is_default)
type Favorite = (i64, String, String, bool);

fn rows(conn: &Connection) -> rusqlite::Result<Vec<Row>> {
    let mut stmt = conn.prepare("SELECT id, name, ref_text, format, audio FROM reference ORDER BY id")?;
    let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))?;
    rows.collect()
}

/// Favourite seeds of cloned voices; preset speakers' ones stay on this Mac.
fn favorites(conn: &Connection) -> rusqlite::Result<Vec<Favorite>> {
    let mut stmt = conn.prepare(
        "SELECT CAST(substr(voice, 5) AS INTEGER), seed, label, is_default FROM favorite_seed
         WHERE voice LIKE 'ref:%' ORDER BY id",
    )?;
    let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))?;
    rows.collect()
}

/// Writes every voice (audio and favourite seeds included) to `path`, a standalone SQLite file
/// with the same `reference` and `favorite_seed` tables (samples aren't exported).
pub fn export_file(conn: &Connection, path: &Path) -> Result<usize, String> {
    let voices = rows(conn).map_err(|e| e.to_string())?;
    let favs = favorites(conn).map_err(|e| e.to_string())?;
    if path.exists() {
        fs::remove_file(path).map_err(|e| format!("No se pudo sobrescribir {}: {e}", path.display()))?;
    }
    let mut out = Connection::open(path).map_err(|e| e.to_string())?;
    migrate(&out).map_err(|e| e.to_string())?;
    crate::favorites::migrate(&out).map_err(|e| e.to_string())?;
    let tx = out.transaction().map_err(|e| e.to_string())?;
    for (id, name, ref_text, format, audio) in &voices {
        tx.execute(
            "INSERT INTO reference (id, name, ref_text, format, audio) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![id, name, ref_text, format, audio],
        )
        .map_err(|e| e.to_string())?;
    }
    for (ref_id, seed, label, is_default) in &favs {
        tx.execute(
            "INSERT INTO favorite_seed (voice, seed, label, is_default) VALUES (?1, ?2, ?3, ?4)",
            params![crate::favorites::ref_voice(*ref_id), seed, label, is_default],
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(voices.len())
}

/// Adds the voices in an exported file; a voice with the same name and audio is skipped, so re-importing is harmless.
pub fn import_file(conn: &Connection, path: &Path) -> Result<ImportSummary, String> {
    let src = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(|e| e.to_string())?;
    let voices = rows(&src).map_err(|_| format!("{} no es un fichero de voces de Murmura", path.display()))?;
    let favs = favorites(&src).unwrap_or_default(); // files without the table have no favourites
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    let mut summary = ImportSummary { imported: 0, skipped: 0 };
    let mut local_ids = std::collections::HashMap::new();
    for (src_id, name, ref_text, format, audio) in voices {
        let (name, ref_text) = validate(&name, &ref_text)?;
        let existing: Option<i64> = tx
            .query_row("SELECT id FROM reference WHERE name = ?1 AND audio = ?2", params![name, audio], |r| r.get(0))
            .optional()
            .map_err(|e| e.to_string())?;
        let id = match existing {
            Some(id) => {
                summary.skipped += 1;
                id
            }
            None => {
                tx.execute(
                    "INSERT INTO reference (name, ref_text, format, audio) VALUES (?1, ?2, ?3, ?4)",
                    params![name, ref_text, format, audio],
                )
                .map_err(|e| format!("Voz «{name}» no válida: {e}"))?;
                summary.imported += 1;
                tx.last_insert_rowid()
            }
        };
        local_ids.insert(src_id, id);
    }
    for (src_id, seed, label, is_default) in favs {
        let Some(id) = local_ids.get(&src_id) else { continue };
        let voice = crate::favorites::ref_voice(*id);
        // Existing favourites and defaults on this Mac win.
        tx.execute(
            "INSERT OR IGNORE INTO favorite_seed (voice, seed, label, is_default)
             VALUES (?1, ?2, ?3, ?4 AND NOT EXISTS (SELECT 1 FROM favorite_seed WHERE voice = ?1 AND is_default))",
            params![voice, seed, label, is_default],
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(summary)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        migrate(&conn).unwrap();
        crate::generations::migrate(&conn).unwrap();
        crate::favorites::migrate(&conn).unwrap();
        conn
    }

    fn tmp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("voiceclone-test-{tag}-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn add_list_export_delete_roundtrip() {
        let conn = db();
        let dir = tmp_dir("roundtrip");
        let src = dir.join("voz.WAV");
        fs::write(&src, b"RIFF-fake").unwrap();

        let r = add(&conn, " Ana ", " Hola, soy Ana. ", &src).unwrap();
        assert_eq!((r.name.as_str(), r.ref_text.as_str(), r.format.as_str()), ("Ana", "Hola, soy Ana.", "wav"));
        assert_eq!(list(&conn).unwrap(), vec![r]);

        let out = export_audio(&conn, 1, &dir.join("cache")).unwrap();
        assert_eq!(fs::read(&out).unwrap(), b"RIFF-fake");
        assert!(out.ends_with("ref-1.wav"));

        delete(&conn, 1).unwrap();
        assert!(list(&conn).unwrap().is_empty());
        assert!(export_audio(&conn, 1, &dir).is_err());
    }

    #[test]
    fn update_keeps_or_replaces_audio() {
        let conn = db();
        let dir = tmp_dir("update");
        let (wav, mp3) = (dir.join("a.wav"), dir.join("b.mp3"));
        fs::write(&wav, b"RIFF-a").unwrap();
        fs::write(&mp3, b"ID3-b").unwrap();
        let r = add(&conn, "Ana", "Hola", &wav).unwrap();

        let u = update(&conn, r.id, " Ana B ", " Adiós ", None).unwrap();
        assert_eq!((u.name.as_str(), u.ref_text.as_str(), u.format.as_str()), ("Ana B", "Adiós", "wav"));
        assert_eq!(fs::read(export_audio(&conn, r.id, &dir.join("c1")).unwrap()).unwrap(), b"RIFF-a");

        let u = update(&conn, r.id, "Ana B", "Adiós", Some(&mp3)).unwrap();
        assert_eq!(u.format, "mp3");
        assert_eq!(fs::read(export_audio(&conn, r.id, &dir.join("c2")).unwrap()).unwrap(), b"ID3-b");

        assert!(update(&conn, r.id, "", "x", None).is_err());
        assert!(update(&conn, 999, "X", "x", None).is_err());
        assert_eq!(list(&conn).unwrap(), vec![u]);
    }

    #[test]
    fn replace_audio_stores_wav_only() {
        let conn = db();
        let dir = tmp_dir("replace");
        let mp3 = dir.join("a.mp3");
        fs::write(&mp3, b"ID3-a").unwrap();
        let r = add(&conn, "Ana", "Hola", &mp3).unwrap();

        assert!(replace_audio(&conn, r.id, b"ID3-nope").is_err());
        replace_audio(&conn, r.id, b"RIFF-cut").unwrap();
        assert_eq!(audio(&conn, r.id).unwrap(), b"RIFF-cut");
        assert_eq!(list(&conn).unwrap()[0].format, "wav");
        assert!(replace_audio(&conn, 999, b"RIFF").is_err());
    }

    #[test]
    fn rejects_unsupported_format_and_empty_fields() {
        let conn = db();
        let dir = tmp_dir("reject");
        let flac = dir.join("voz.flac");
        fs::write(&flac, b"x").unwrap();
        assert!(add(&conn, "Ana", "Hola", &flac).is_err());
        assert!(add(&conn, "  ", "Hola", &dir.join("voz.mp3")).is_err());
        assert!(list(&conn).unwrap().is_empty());
    }

    #[test]
    fn export_import_roundtrip_skips_duplicates() {
        let dir = tmp_dir("pack");
        let (a, b) = (db(), db());
        let (wav, mp3) = (dir.join("a.wav"), dir.join("b.mp3"));
        fs::write(&wav, b"RIFF-a").unwrap();
        fs::write(&mp3, b"ID3-b").unwrap();
        add(&a, "Ana", "Hola", &wav).unwrap();
        add(&a, "Bea", "Adiós", &mp3).unwrap();
        add(&b, "Ana", "Otra", &mp3).unwrap(); // same name, different audio: not a duplicate

        let pack = dir.join("voces.murmura-voices");
        fs::write(&pack, b"stale").unwrap();
        assert_eq!(export_file(&a, &pack).unwrap(), 2);

        assert_eq!(import_file(&b, &pack).unwrap(), ImportSummary { imported: 2, skipped: 0 });
        assert_eq!(import_file(&b, &pack).unwrap(), ImportSummary { imported: 0, skipped: 2 });
        let names: Vec<_> = list(&b).unwrap().into_iter().map(|r| (r.name, r.format)).collect();
        assert_eq!(names.len(), 3);
        assert!(names.contains(&("Bea".into(), "mp3".into())));
        let bea = list(&b).unwrap().into_iter().find(|r| r.name == "Bea").unwrap();
        assert_eq!(audio(&b, bea.id).unwrap(), b"ID3-b");
    }

    #[test]
    fn import_rejects_foreign_files() {
        let dir = tmp_dir("foreign");
        let conn = db();
        let junk = dir.join("junk.murmura-voices");
        fs::write(&junk, b"not a database at all, just text....").unwrap();
        assert!(import_file(&conn, &junk).is_err());
        let empty_db = dir.join("other.db");
        Connection::open(&empty_db).unwrap().execute_batch("CREATE TABLE x (y)").unwrap();
        assert!(import_file(&conn, &empty_db).is_err());
        assert!(list(&conn).unwrap().is_empty());
    }

    #[test]
    fn favorites_travel_with_their_voice() {
        let dir = tmp_dir("favs");
        let (a, b) = (db(), db());
        let wav = dir.join("a.wav");
        fs::write(&wav, b"RIFF-a").unwrap();
        let ana = add(&a, "Ana", "Hola", &wav).unwrap();
        crate::favorites::add(&a, &crate::favorites::ref_voice(ana.id), "42", "", None).unwrap();
        crate::favorites::add(&a, &crate::favorites::ref_voice(ana.id), "7", "", None).unwrap();
        crate::favorites::add(&a, "speaker:Vivian", "9", "", None).unwrap();
        crate::favorites::set_default(&a, 1, true).unwrap();
        crate::favorites::rename(&a, 1, "cálida").unwrap();

        // b already has Ana (same audio) with another default favourite.
        add(&b, "Otra", "x", &wav).unwrap();
        let ana_b = add(&b, "Ana", "Hola", &wav).unwrap();
        crate::favorites::add(&b, &crate::favorites::ref_voice(ana_b.id), "1", "", None).unwrap();
        crate::favorites::set_default(&b, 1, true).unwrap();

        let pack = dir.join("v.murmura-voices");
        export_file(&a, &pack).unwrap();
        assert_eq!(import_file(&b, &pack).unwrap(), ImportSummary { imported: 0, skipped: 1 });
        let favs: Vec<_> = crate::favorites::list(&b)
            .unwrap()
            .into_iter()
            .map(|f| (f.voice, f.seed, f.label, f.is_default))
            .collect();
        let v = crate::favorites::ref_voice(ana_b.id);
        assert_eq!(
            favs,
            [
                (v.clone(), "1".into(), "".into(), true),
                (v.clone(), "42".into(), "cálida".into(), false),
                (v, "7".into(), "".into(), false),
            ]
        );

        delete(&b, ana_b.id).unwrap();
        assert!(crate::favorites::list(&b).unwrap().is_empty());
    }
}
