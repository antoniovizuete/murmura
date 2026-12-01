//! History of generated audio, stored as WAV BLOBs next to the voice references.

use std::{fs, path::PathBuf};

use rusqlite::{params, params_from_iter, Connection};
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Generation {
    pub id: i64,
    /// UTC, ISO 8601 (`2026-11-29T21:15:00Z`)
    pub created_at: String,
    pub text: String,
    pub variant: String,
    pub voice: String,
    pub model: String,
    pub bytes: i64,
    /// Opaque JSON with every form value used, so the UI can restore it. None for old rows.
    pub params: Option<String>,
    /// Set for project takes (see `projects`); None for the History.
    pub segment_id: Option<i64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewGeneration {
    pub text: String,
    pub variant: String,
    pub voice: String,
    pub model: String,
    pub params: String,
    #[serde(default)]
    pub segment_id: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct ExportItem {
    pub id: i64,
    pub path: PathBuf,
}

pub fn migrate(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS generation (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
            text       TEXT NOT NULL,
            variant    TEXT NOT NULL,
            voice      TEXT NOT NULL,
            model      TEXT NOT NULL,
            audio      BLOB NOT NULL,
            params     TEXT
        )",
    )?;
    // v0.1.1 databases predate the params column.
    if conn.prepare("SELECT params FROM generation LIMIT 0").is_err() {
        conn.execute_batch("ALTER TABLE generation ADD COLUMN params TEXT")?;
    }
    // v0.3 databases predate projects.
    if conn.prepare("SELECT segment_id FROM generation LIMIT 0").is_err() {
        conn.execute_batch("ALTER TABLE generation ADD COLUMN segment_id INTEGER")?;
    }
    Ok(())
}

/// IPC body: u32 LE length of the metadata JSON, the JSON, then the WAV bytes.
/// (Metadata in a header would hit header size limits with long texts.)
pub fn split_payload(body: &[u8]) -> Result<(NewGeneration, &[u8]), String> {
    let len = body.get(..4).ok_or("Cuerpo demasiado corto")?;
    let len = u32::from_le_bytes(len.try_into().unwrap()) as usize;
    let json = body.get(4..4 + len).ok_or("Metadatos truncados")?;
    let meta = serde_json::from_slice(json).map_err(|e| format!("Metadatos no válidos: {e}"))?;
    Ok((meta, &body[4 + len..]))
}

const COLUMNS: &str = "id, created_at, text, variant, voice, model, length(audio), params, segment_id";

fn row(r: &rusqlite::Row) -> rusqlite::Result<Generation> {
    Ok(Generation {
        id: r.get(0)?,
        created_at: r.get(1)?,
        text: r.get(2)?,
        variant: r.get(3)?,
        voice: r.get(4)?,
        model: r.get(5)?,
        bytes: r.get(6)?,
        params: r.get(7)?,
        segment_id: r.get(8)?,
    })
}

pub fn add(conn: &Connection, meta: &NewGeneration, audio: &[u8]) -> Result<Generation, String> {
    if !audio.starts_with(b"RIFF") {
        return Err("El audio debe ser un WAV".into());
    }
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    tx.execute(
        "INSERT INTO generation (text, variant, voice, model, audio, params, segment_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![meta.text, meta.variant, meta.voice, meta.model, audio, meta.params, meta.segment_id],
    )
    .map_err(|e| e.to_string())?;
    let id = tx.last_insert_rowid();
    // A new take becomes the chosen one: you regenerate because you didn't like the current one.
    if let Some(segment) = meta.segment_id {
        let changed = tx
            .execute("UPDATE segment SET take_id = ?1 WHERE id = ?2", params![id, segment])
            .map_err(|e| e.to_string())?;
        if changed == 0 {
            return Err(format!("Fragmento {segment} no encontrado"));
        }
    }
    let g = tx
        .query_row(&format!("SELECT {COLUMNS} FROM generation WHERE id = ?1"), [id], row)
        .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())?;
    Ok(g)
}

pub fn list(conn: &Connection) -> Result<Vec<Generation>, String> {
    let mut stmt = conn
        .prepare(&format!("SELECT {COLUMNS} FROM generation WHERE segment_id IS NULL ORDER BY id DESC"))
        .map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], row).map_err(|e| e.to_string())?;
    rows.collect::<Result<_, _>>().map_err(|e| e.to_string())
}

/// Every take of a project's segments, oldest first.
pub fn list_takes(conn: &Connection, project: i64) -> Result<Vec<Generation>, String> {
    let mut stmt = conn
        .prepare(&format!(
            "SELECT {COLUMNS} FROM generation
             WHERE segment_id IN (SELECT id FROM segment WHERE project_id = ?1) ORDER BY id"
        ))
        .map_err(|e| e.to_string())?;
    let rows = stmt.query_map([project], row).map_err(|e| e.to_string())?;
    rows.collect::<Result<_, _>>().map_err(|e| e.to_string())
}

pub fn audio(conn: &Connection, id: i64) -> Result<Vec<u8>, String> {
    conn.query_row("SELECT audio FROM generation WHERE id = ?1", [id], |r| r.get(0))
        .map_err(|e| format!("Audio {id} no encontrado: {e}"))
}

/// Stores an edited (e.g. trimmed) audio produced by the UI.
pub fn replace_audio(conn: &Connection, id: i64, wav: &[u8]) -> Result<(), String> {
    if !wav.starts_with(b"RIFF") {
        return Err("El audio editado debe ser WAV".into());
    }
    let changed = conn
        .execute("UPDATE generation SET audio = ?1 WHERE id = ?2", rusqlite::params![wav, id])
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err(format!("Audio {id} no encontrado"));
    }
    Ok(())
}

/// Writes each BLOB to the path the user picked in a save/folder dialog.
pub fn export(conn: &Connection, items: &[ExportItem]) -> Result<(), String> {
    for item in items {
        let bytes = audio(conn, item.id)?;
        fs::write(&item.path, bytes).map_err(|e| format!("No se pudo escribir {}: {e}", item.path.display()))?;
    }
    Ok(())
}

pub fn delete(conn: &Connection, ids: &[i64]) -> Result<(), String> {
    if ids.is_empty() {
        return Ok(());
    }
    let placeholders = vec!["?"; ids.len()].join(",");
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    tx.execute(&format!("DELETE FROM generation WHERE id IN ({placeholders})"), params_from_iter(ids))
        .map_err(|e| e.to_string())?;
    tx.execute(&format!("UPDATE segment SET take_id = NULL WHERE take_id IN ({placeholders})"), params_from_iter(ids))
        .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        migrate(&conn).unwrap();
        crate::projects::migrate(&conn).unwrap();
        conn
    }

    fn meta(text: &str) -> NewGeneration {
        NewGeneration {
            text: text.into(),
            variant: "base".into(),
            voice: "Marta".into(),
            model: "m".into(),
            params: r#"{"seed":"7"}"#.into(),
            segment_id: None,
        }
    }

    #[test]
    fn add_list_export_delete() {
        let conn = db();
        let a = add(&conn, &meta("uno"), b"RIFF-a").unwrap();
        let b = add(&conn, &meta("dos"), b"RIFF-bb").unwrap();
        assert_eq!((a.text.as_str(), a.bytes, a.params.as_deref()), ("uno", 6, Some(r#"{"seed":"7"}"#)));
        assert!(a.created_at.ends_with('Z'), "{}", a.created_at);

        let ids: Vec<i64> = list(&conn).unwrap().iter().map(|g| g.id).collect();
        assert_eq!(ids, vec![b.id, a.id], "newest first");

        let dir = std::env::temp_dir().join(format!("voiceclone-gen-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let items = [ExportItem { id: a.id, path: dir.join("a.wav") }, ExportItem { id: b.id, path: dir.join("b.wav") }];
        export(&conn, &items).unwrap();
        assert_eq!(fs::read(dir.join("b.wav")).unwrap(), b"RIFF-bb");

        delete(&conn, &[a.id, b.id]).unwrap();
        assert!(list(&conn).unwrap().is_empty());
        assert!(audio(&conn, a.id).is_err());
        delete(&conn, &[]).unwrap();
    }

    #[test]
    fn migrates_databases_without_params() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE generation (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL DEFAULT 'x',
             text TEXT NOT NULL, variant TEXT NOT NULL, voice TEXT NOT NULL, model TEXT NOT NULL, audio BLOB NOT NULL);
             INSERT INTO generation (text, variant, voice, model, audio) VALUES ('old', 'base', 'v', 'm', x'00');",
        )
        .unwrap();
        migrate(&conn).unwrap();
        migrate(&conn).unwrap(); // idempotent
        crate::projects::migrate(&conn).unwrap();
        assert_eq!(list(&conn).unwrap()[0].params, None);
        assert_eq!(list(&conn).unwrap()[0].segment_id, None);
        add(&conn, &meta("new"), b"RIFF").unwrap();
    }

    #[test]
    fn split_payload_reads_length_prefixed_metadata() {
        let json = br#"{"text":"hola","variant":"base","voice":"v","model":"m","params":"{}"}"#;
        let mut body = (json.len() as u32).to_le_bytes().to_vec();
        body.extend_from_slice(json);
        body.extend_from_slice(b"RIFFdata");
        let (meta, audio) = split_payload(&body).unwrap();
        assert_eq!((meta.text.as_str(), audio), ("hola", &b"RIFFdata"[..]));
        assert!(split_payload(&body[..10]).is_err());
        assert!(split_payload(b"\x01").is_err());
    }

    #[test]
    fn replace_audio_updates_bytes() {
        let conn = db();
        let a = add(&conn, &meta("uno"), b"RIFF-long").unwrap();
        assert!(replace_audio(&conn, a.id, b"ID3").is_err());
        replace_audio(&conn, a.id, b"RIFF").unwrap();
        assert_eq!(audio(&conn, a.id).unwrap(), b"RIFF");
        assert_eq!(list(&conn).unwrap()[0].bytes, 4);
        assert!(replace_audio(&conn, 999, b"RIFF").is_err());
    }

    #[test]
    fn rejects_non_wav() {
        assert!(add(&db(), &meta("x"), b"ID3-mp3").is_err());
    }

    #[test]
    fn take_for_missing_segment_is_rejected_and_not_stored() {
        let conn = db();
        let m = NewGeneration { segment_id: Some(42), ..meta("x") };
        assert!(add(&conn, &m, b"RIFF").is_err());
        let n: i64 = conn.query_row("SELECT count(*) FROM generation", [], |r| r.get(0)).unwrap();
        assert_eq!(n, 0);
    }
}
