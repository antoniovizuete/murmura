//! Projects: a text split into ordered segments, each with its own takes (rows in `generation`).
//! There is no `PRAGMA foreign_keys`, so cascades are explicit deletes inside a transaction.

use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
};

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: i64,
    pub name: String,
    /// GenerateForm JSON shared by every segment (opaque to Rust).
    pub settings: String,
    pub created_at: String,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Segment {
    pub id: i64,
    pub position: i64,
    pub text: String,
    /// The chosen take; None until the segment is generated.
    pub take_id: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct SegmentInput {
    /// None for a new segment.
    pub id: Option<i64>,
    pub text: String,
}

pub fn migrate(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS project (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            name       TEXT NOT NULL,
            settings   TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
        );
        CREATE TABLE IF NOT EXISTS segment (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            project_id INTEGER NOT NULL,
            position   INTEGER NOT NULL,
            text       TEXT NOT NULL,
            take_id    INTEGER
        );
        CREATE INDEX IF NOT EXISTS segment_project ON segment (project_id, position);",
    )
}

const PROJECT_COLUMNS: &str = "id, name, settings, created_at";

fn project_row(r: &rusqlite::Row) -> rusqlite::Result<Project> {
    Ok(Project { id: r.get(0)?, name: r.get(1)?, settings: r.get(2)?, created_at: r.get(3)? })
}

fn get(conn: &Connection, id: i64) -> Result<Project, String> {
    conn.query_row(&format!("SELECT {PROJECT_COLUMNS} FROM project WHERE id = ?1"), [id], project_row)
        .map_err(|e| format!("Proyecto {id} no encontrado: {e}"))
}

fn valid_name(name: &str) -> Result<&str, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("El nombre del proyecto no puede estar vacío".into());
    }
    Ok(name)
}

pub fn create(conn: &Connection, name: &str, settings: &str) -> Result<Project, String> {
    conn.execute("INSERT INTO project (name, settings) VALUES (?1, ?2)", params![valid_name(name)?, settings])
        .map_err(|e| e.to_string())?;
    get(conn, conn.last_insert_rowid())
}

pub fn list(conn: &Connection) -> Result<Vec<Project>, String> {
    let mut stmt = conn
        .prepare(&format!("SELECT {PROJECT_COLUMNS} FROM project ORDER BY id DESC"))
        .map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], project_row).map_err(|e| e.to_string())?;
    rows.collect::<Result<_, _>>().map_err(|e| e.to_string())
}

/// Renames and/or replaces the shared settings.
pub fn update(conn: &Connection, id: i64, name: &str, settings: &str) -> Result<Project, String> {
    let changed = conn
        .execute("UPDATE project SET name = ?1, settings = ?2 WHERE id = ?3", params![valid_name(name)?, settings, id])
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err(format!("Proyecto {id} no encontrado"));
    }
    get(conn, id)
}

/// Deletes the project with its segments and their takes.
pub fn delete(conn: &Connection, id: i64) -> Result<(), String> {
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    tx.execute(
        "DELETE FROM generation WHERE segment_id IN (SELECT id FROM segment WHERE project_id = ?1)",
        [id],
    )
    .map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM segment WHERE project_id = ?1", [id]).map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM project WHERE id = ?1", [id]).map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}

pub fn list_segments(conn: &Connection, project: i64) -> Result<Vec<Segment>, String> {
    let mut stmt = conn
        .prepare("SELECT id, position, text, take_id FROM segment WHERE project_id = ?1 ORDER BY position")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([project], |r| Ok(Segment { id: r.get(0)?, position: r.get(1)?, text: r.get(2)?, take_id: r.get(3)? }))
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<_, _>>().map_err(|e| e.to_string())
}

/// The UI sends the full ordered list, so edit/split/merge/move/delete are one call:
/// sent ids are kept (with their takes), new items are inserted, missing segments are deleted with their takes.
pub fn save_segments(conn: &Connection, project: i64, items: &[SegmentInput]) -> Result<Vec<Segment>, String> {
    get(conn, project)?;
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    let existing: HashSet<i64> = {
        let mut stmt = tx.prepare("SELECT id FROM segment WHERE project_id = ?1").map_err(|e| e.to_string())?;
        let ids = stmt.query_map([project], |r| r.get(0)).map_err(|e| e.to_string())?;
        ids.collect::<Result<_, _>>().map_err(|e| e.to_string())?
    };
    let mut kept = HashSet::new();
    for id in items.iter().filter_map(|i| i.id) {
        if !existing.contains(&id) {
            return Err(format!("El fragmento {id} no pertenece al proyecto"));
        }
        if !kept.insert(id) {
            return Err(format!("Fragmento {id} repetido"));
        }
    }
    for gone in existing.difference(&kept) {
        tx.execute("DELETE FROM generation WHERE segment_id = ?1", [gone]).map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM segment WHERE id = ?1", [gone]).map_err(|e| e.to_string())?;
    }
    for (position, item) in items.iter().enumerate() {
        match item.id {
            Some(id) => tx.execute(
                "UPDATE segment SET position = ?1, text = ?2 WHERE id = ?3",
                params![position as i64, item.text, id],
            ),
            None => tx.execute(
                "INSERT INTO segment (project_id, position, text) VALUES (?1, ?2, ?3)",
                params![project, position as i64, item.text],
            ),
        }
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    list_segments(conn, project)
}

/// Picks one of the segment's own takes.
pub fn choose_take(conn: &Connection, segment: i64, take: i64) -> Result<(), String> {
    let changed = conn
        .execute(
            "UPDATE segment SET take_id = ?1 WHERE id = ?2
             AND EXISTS (SELECT 1 FROM generation WHERE id = ?1 AND segment_id = ?2)",
            params![take, segment],
        )
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err(format!("La toma {take} no es del fragmento {segment}"));
    }
    Ok(())
}

/// A parsed WAV: the raw `fmt ` chunk body (any encoding) and the sample bytes.
#[derive(Debug, PartialEq)]
struct Wav {
    fmt: Vec<u8>,
    data: Vec<u8>,
}

impl Wav {
    fn sample_rate(&self) -> u32 {
        u32::from_le_bytes(self.fmt[4..8].try_into().unwrap())
    }
    fn block_align(&self) -> usize {
        u16::from_le_bytes(self.fmt[12..14].try_into().unwrap()) as usize
    }
}

/// Walks the RIFF chunks: the server's WAVs aren't guaranteed to have the canonical 44-byte header.
fn parse_wav(bytes: &[u8]) -> Result<Wav, String> {
    if bytes.len() < 12 || &bytes[..4] != b"RIFF" || &bytes[8..12] != b"WAVE" {
        return Err("No es un WAV".into());
    }
    let (mut fmt, mut data, mut at) = (None, None, 12);
    while at + 8 <= bytes.len() {
        let id = &bytes[at..at + 4];
        let size = u32::from_le_bytes(bytes[at + 4..at + 8].try_into().unwrap()) as usize;
        let body = bytes.get(at + 8..at + 8 + size).unwrap_or(&bytes[at + 8..]); // tolerate a truncated last chunk
        match id {
            b"fmt " => fmt = Some(body.to_vec()),
            b"data" => data = Some(body.to_vec()),
            _ => {}
        }
        at += 8 + size + size % 2;
    }
    match (fmt, data) {
        (Some(fmt), Some(data)) if fmt.len() >= 16 => Ok(Wav { fmt, data }),
        _ => Err("WAV sin cabecera fmt o sin datos".into()),
    }
}

fn write_wav(fmt: &[u8], data: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(20 + fmt.len() + data.len() + 1);
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&((4 + 8 + fmt.len() + 8 + data.len() + data.len() % 2) as u32).to_le_bytes());
    out.extend_from_slice(b"WAVEfmt ");
    out.extend_from_slice(&(fmt.len() as u32).to_le_bytes());
    out.extend_from_slice(fmt);
    out.extend_from_slice(b"data");
    out.extend_from_slice(&(data.len() as u32).to_le_bytes());
    out.extend_from_slice(data);
    if data.len() % 2 == 1 {
        out.push(0);
    }
    out
}

/// Concatenates WAVs of the same format with `gap_ms` of silence between them.
fn join_wavs(parts: &[Wav], gap_ms: u32) -> Result<Vec<u8>, String> {
    let first = parts.first().ok_or("No hay audios que unir")?;
    if let Some(i) = parts.iter().position(|w| w.fmt[..16] != first.fmt[..16]) {
        return Err(format!("El fragmento {} tiene otro formato de audio", i + 1));
    }
    let frames = first.sample_rate() as usize * gap_ms as usize / 1000;
    // 8-bit PCM is unsigned (silence = 128); everything else is signed or float (silence = 0).
    let bits = u16::from_le_bytes(first.fmt[14..16].try_into().unwrap());
    let silence = vec![if bits == 8 { 128 } else { 0 }; frames * first.block_align()];
    let mut data = Vec::new();
    for (i, w) in parts.iter().enumerate() {
        if i > 0 {
            data.extend_from_slice(&silence);
        }
        data.extend_from_slice(&w.data);
    }
    Ok(write_wav(&first.fmt, &data))
}

/// "Diseño de voz: capítulo 1" → "diseno-de-voz-capitulo-1"
fn slug(name: &str) -> String {
    let folded: String = name
        .to_lowercase()
        .chars()
        .map(|c| match c {
            'á' | 'à' | 'â' | 'ä' => 'a',
            'é' | 'è' | 'ê' | 'ë' => 'e',
            'í' | 'ì' | 'î' | 'ï' => 'i',
            'ó' | 'ò' | 'ô' | 'ö' => 'o',
            'ú' | 'ù' | 'û' | 'ü' => 'u',
            'ñ' => 'n',
            'ç' => 'c',
            c if c.is_ascii_alphanumeric() => c,
            _ => '-',
        })
        .collect();
    let s = folded.split('-').filter(|p| !p.is_empty()).collect::<Vec<_>>().join("-");
    if s.is_empty() { "proyecto".into() } else { s }
}

/// Writes `slug-01.wav…` (numbered) and/or `slug.wav` (joined) into `dir`. Returns the files written.
pub fn export(conn: &Connection, project: i64, dir: &Path, numbered: bool, joined: bool, gap_ms: u32) -> Result<Vec<PathBuf>, String> {
    let name = slug(&get(conn, project)?.name);
    let segments = list_segments(conn, project)?;
    if segments.is_empty() {
        return Err("El proyecto no tiene fragmentos".into());
    }
    let audios = segments
        .iter()
        .enumerate()
        .map(|(i, s)| match s.take_id {
            Some(take) => crate::generations::audio(conn, take),
            None => Err(format!("El fragmento {} aún no tiene audio", i + 1)),
        })
        .collect::<Result<Vec<_>, _>>()?;

    let write = |file: String, bytes: &[u8]| {
        let path = dir.join(file);
        fs::write(&path, bytes).map_err(|e| format!("No se pudo escribir {}: {e}", path.display()))?;
        Ok::<_, String>(path)
    };
    let mut written = Vec::new();
    if joined {
        let parts = audios.iter().map(|a| parse_wav(a)).collect::<Result<Vec<_>, _>>()?;
        written.push(write(format!("{name}.wav"), &join_wavs(&parts, gap_ms)?)?);
    }
    if numbered {
        let width = audios.len().to_string().len().max(2);
        for (i, audio) in audios.iter().enumerate() {
            written.push(write(format!("{name}-{:0width$}.wav", i + 1), audio)?);
        }
    }
    Ok(written)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::generations::{self, NewGeneration};

    fn db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        generations::migrate(&conn).unwrap();
        migrate(&conn).unwrap();
        migrate(&conn).unwrap(); // idempotent
        conn
    }

    fn input(id: Option<i64>, text: &str) -> SegmentInput {
        SegmentInput { id, text: text.into() }
    }

    fn take(conn: &Connection, segment: i64, text: &str) -> i64 {
        take_audio(conn, segment, text, b"RIFF")
    }

    fn take_audio(conn: &Connection, segment: i64, text: &str, wav: &[u8]) -> i64 {
        let meta = NewGeneration {
            text: text.into(),
            variant: "base".into(),
            voice: "v".into(),
            model: "m".into(),
            params: "{}".into(),
            segment_id: Some(segment),
        };
        generations::add(conn, &meta, wav).unwrap().id
    }

    fn texts(segs: &[Segment]) -> Vec<&str> {
        segs.iter().map(|s| s.text.as_str()).collect()
    }

    #[test]
    fn create_list_update_delete() {
        let conn = db();
        assert!(create(&conn, "  ", "{}").is_err());
        let a = create(&conn, " Audiolibro ", r#"{"variant":"base"}"#).unwrap();
        let b = create(&conn, "Podcast", "{}").unwrap();
        assert_eq!(a.name, "Audiolibro");
        assert!(a.created_at.ends_with('Z'));
        assert_eq!(list(&conn).unwrap().iter().map(|p| p.id).collect::<Vec<_>>(), [b.id, a.id]);

        let a2 = update(&conn, a.id, "Libro", r#"{"variant":"custom_voice"}"#).unwrap();
        assert_eq!((a2.name.as_str(), a2.settings.as_str()), ("Libro", r#"{"variant":"custom_voice"}"#));
        assert!(update(&conn, 999, "x", "{}").is_err());

        let segs = save_segments(&conn, a.id, &[input(None, "uno")]).unwrap();
        let t = take(&conn, segs[0].id, "uno");
        delete(&conn, a.id).unwrap();
        assert_eq!(list(&conn).unwrap().len(), 1);
        assert!(list_segments(&conn, a.id).unwrap().is_empty());
        assert!(generations::audio(&conn, t).is_err(), "takes go with the project");
    }

    #[test]
    fn save_segments_keeps_inserts_reorders_and_deletes() {
        let conn = db();
        let p = create(&conn, "p", "{}").unwrap().id;
        let s = save_segments(&conn, p, &[input(None, "a"), input(None, "b"), input(None, "c")]).unwrap();
        assert_eq!(texts(&s), ["a", "b", "c"]);
        let (a, b, c) = (s[0].id, s[1].id, s[2].id);
        let tb = take(&conn, b, "b");
        let tc = take(&conn, c, "c");

        // Move c first, edit a, drop b, insert a new one at the end.
        let s = save_segments(&conn, p, &[input(Some(c), "c"), input(Some(a), "a2"), input(None, "d")]).unwrap();
        assert_eq!(texts(&s), ["c", "a2", "d"]);
        assert_eq!(s.iter().map(|x| x.position).collect::<Vec<_>>(), [0, 1, 2]);
        assert_eq!((s[0].id, s[0].take_id), (c, Some(tc)), "kept segment keeps its take");
        assert!(generations::audio(&conn, tb).is_err(), "removed segment loses its takes");
        assert!(generations::audio(&conn, tc).is_ok());
    }

    #[test]
    fn save_segments_rejects_foreign_or_repeated_ids() {
        let conn = db();
        let p = create(&conn, "p", "{}").unwrap().id;
        let q = create(&conn, "q", "{}").unwrap().id;
        let foreign = save_segments(&conn, q, &[input(None, "x")]).unwrap()[0].id;
        let own = save_segments(&conn, p, &[input(None, "a")]).unwrap()[0].id;
        assert!(save_segments(&conn, p, &[input(Some(foreign), "x")]).is_err());
        assert!(save_segments(&conn, p, &[input(Some(own), "a"), input(Some(own), "a")]).is_err());
        assert!(save_segments(&conn, 999, &[]).is_err());
        assert_eq!(texts(&list_segments(&conn, p).unwrap()), ["a"], "failed call changes nothing");
        assert_eq!(texts(&list_segments(&conn, q).unwrap()), ["x"]);
    }

    #[test]
    fn new_take_is_chosen_and_any_own_take_can_be_chosen() {
        let conn = db();
        let p = create(&conn, "p", "{}").unwrap().id;
        let s = save_segments(&conn, p, &[input(None, "a"), input(None, "b")]).unwrap();
        let t1 = take(&conn, s[0].id, "a");
        let t2 = take(&conn, s[0].id, "a");
        let other = take(&conn, s[1].id, "b");
        assert_eq!(list_segments(&conn, p).unwrap()[0].take_id, Some(t2), "latest take is chosen");

        choose_take(&conn, s[0].id, t1).unwrap();
        assert_eq!(list_segments(&conn, p).unwrap()[0].take_id, Some(t1));
        assert!(choose_take(&conn, s[0].id, other).is_err());

        generations::delete(&conn, &[t1]).unwrap();
        assert_eq!(list_segments(&conn, p).unwrap()[0].take_id, None, "deleted chosen take is unset");
        assert_eq!(generations::list_takes(&conn, p).unwrap().len(), 2);
        assert!(generations::list(&conn).unwrap().is_empty(), "takes stay out of History");
    }

    /// 16-bit mono PCM `fmt ` body at `rate`.
    fn fmt16(rate: u32) -> Vec<u8> {
        let mut f = vec![1, 0, 1, 0];
        f.extend_from_slice(&rate.to_le_bytes());
        f.extend_from_slice(&(rate * 2).to_le_bytes());
        f.extend_from_slice(&[2, 0, 16, 0]);
        f
    }

    #[test]
    fn parse_wav_skips_extra_chunks() {
        let canonical = write_wav(&fmt16(1000), &[1, 2, 3, 4]);
        assert_eq!(canonical.len(), 48);
        assert_eq!(parse_wav(&canonical).unwrap(), Wav { fmt: fmt16(1000), data: vec![1, 2, 3, 4] });

        // LIST chunk (odd size → padded) before fmt/data, as some encoders write.
        let mut odd = b"RIFF\0\0\0\0WAVELIST\x03\0\0\0abc\0".to_vec();
        odd.extend_from_slice(&canonical[12..]);
        assert_eq!(parse_wav(&odd).unwrap().data, [1, 2, 3, 4]);

        assert!(parse_wav(b"ID3...").is_err());
        assert!(parse_wav(b"RIFF\0\0\0\0WAVE").is_err());
    }

    #[test]
    fn join_wavs_inserts_silence_and_checks_format() {
        let a = Wav { fmt: fmt16(1000), data: vec![1, 1] };
        let b = Wav { fmt: fmt16(1000), data: vec![2, 2, 2, 2] };
        let joined = parse_wav(&join_wavs(&[a, b], 3).unwrap()).unwrap();
        // 3 ms at 1 kHz = 3 frames × 2 bytes of silence.
        assert_eq!(joined.data, [1, 1, 0, 0, 0, 0, 0, 0, 2, 2, 2, 2]);

        let c = Wav { fmt: fmt16(1000), data: vec![1, 1] };
        let d = Wav { fmt: fmt16(2000), data: vec![2, 2] };
        assert!(join_wavs(&[c, d], 0).unwrap_err().contains("fragmento 2"));
        assert!(join_wavs(&[], 0).is_err());
    }

    #[test]
    fn slug_folds_accents_and_never_empties() {
        assert_eq!(slug("Diseño de voz: capítulo 1"), "diseno-de-voz-capitulo-1");
        assert_eq!(slug("../../etc"), "etc");
        assert_eq!(slug("¡¿?!"), "proyecto");
    }

    #[test]
    fn export_writes_numbered_and_joined_files() {
        let conn = db();
        let p = create(&conn, "Mi Libro", "{}").unwrap().id;
        let s = save_segments(&conn, p, &[input(None, "a"), input(None, "b")]).unwrap();
        let wa = write_wav(&fmt16(1000), &[1, 1]);
        let wb = write_wav(&fmt16(1000), &[2, 2]);
        take_audio(&conn, s[0].id, "a", &wa);

        let dir = std::env::temp_dir().join(format!("murmura-export-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let err = export(&conn, p, &dir, true, true, 1).unwrap_err();
        assert!(err.contains("fragmento 2"), "{err}");

        take_audio(&conn, s[1].id, "b", &wb);
        let files = export(&conn, p, &dir, true, true, 1).unwrap();
        let names: Vec<_> = files.iter().map(|f| f.file_name().unwrap().to_str().unwrap()).collect();
        assert_eq!(names, ["mi-libro.wav", "mi-libro-01.wav", "mi-libro-02.wav"]);
        assert_eq!(fs::read(dir.join("mi-libro-02.wav")).unwrap(), wb);
        assert_eq!(parse_wav(&fs::read(dir.join("mi-libro.wav")).unwrap()).unwrap().data, [1, 1, 0, 0, 2, 2]);

        let empty = create(&conn, "vacío", "{}").unwrap().id;
        assert!(export(&conn, empty, &dir, true, false, 0).is_err());
    }
}
