//! Favourite seeds per voice. `voice` is `ref:<reference id>` (cloned) or `speaker:<name>` (preset).

use rusqlite::{params, Connection};
use serde::Serialize;

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct FavoriteSeed {
    pub id: i64,
    pub voice: String,
    pub seed: String,
    pub label: String,
    pub is_default: bool,
    /// The take that made it a favourite, to listen to it again; None once deleted from the history.
    pub generation_id: Option<i64>,
}

pub fn migrate(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS favorite_seed (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            voice         TEXT NOT NULL,
            seed          TEXT NOT NULL,
            label         TEXT NOT NULL DEFAULT '',
            is_default    INTEGER NOT NULL DEFAULT 0,
            generation_id INTEGER,
            UNIQUE (voice, seed)
        )",
    )
}

pub fn ref_voice(id: i64) -> String {
    format!("ref:{id}")
}

fn valid_voice(voice: &str) -> bool {
    voice.strip_prefix("ref:").is_some_and(|id| id.parse::<i64>().is_ok())
        || voice.strip_prefix("speaker:").is_some_and(|s| !s.is_empty())
}

pub fn list(conn: &Connection) -> Result<Vec<FavoriteSeed>, String> {
    let mut stmt = conn
        // The join drops samples deleted from the history or with their project.
        .prepare(
            "SELECT f.id, f.voice, f.seed, f.label, f.is_default, g.id
             FROM favorite_seed f LEFT JOIN generation g ON g.id = f.generation_id ORDER BY f.id",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(FavoriteSeed {
                id: r.get(0)?,
                voice: r.get(1)?,
                seed: r.get(2)?,
                label: r.get(3)?,
                is_default: r.get(4)?,
                generation_id: r.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<_, _>>().map_err(|e| e.to_string())
}

/// Marks `seed` as a favourite of `voice`; marking it again updates the sample take and a non-empty label.
pub fn add(conn: &Connection, voice: &str, seed: &str, label: &str, generation_id: Option<i64>) -> Result<(), String> {
    let seed = seed.trim();
    if !valid_voice(voice) || seed.parse::<u32>().is_err() {
        return Err(format!("Favorita no válida: {voice} / {seed}"));
    }
    conn.execute(
        "INSERT INTO favorite_seed (voice, seed, label, generation_id) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT (voice, seed) DO UPDATE SET
           generation_id = COALESCE(excluded.generation_id, generation_id),
           label = CASE WHEN excluded.label <> '' THEN excluded.label ELSE label END",
        params![voice, seed, label.trim(), generation_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn rename(conn: &Connection, id: i64, label: &str) -> Result<(), String> {
    conn.execute("UPDATE favorite_seed SET label = ?1 WHERE id = ?2", params![label.trim(), id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// At most one default per voice: setting one clears the others.
pub fn set_default(conn: &Connection, id: i64, on: bool) -> Result<(), String> {
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    if on {
        tx.execute(
            "UPDATE favorite_seed SET is_default = 0
             WHERE voice = (SELECT voice FROM favorite_seed WHERE id = ?1)",
            [id],
        )
        .map_err(|e| e.to_string())?;
    }
    tx.execute("UPDATE favorite_seed SET is_default = ?1 WHERE id = ?2", params![on, id])
        .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}

pub fn delete(conn: &Connection, id: i64) -> Result<(), String> {
    conn.execute("DELETE FROM favorite_seed WHERE id = ?1", [id]).map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        crate::generations::migrate(&conn).unwrap();
        migrate(&conn).unwrap();
        conn
    }

    #[test]
    fn forgets_deleted_samples() {
        let conn = db();
        conn.execute("INSERT INTO generation (id, text, variant, voice, model, audio) VALUES (7, 't', 'base', 'v', 'm', x'00')", [])
            .unwrap();
        add(&conn, "ref:1", "1", "", Some(7)).unwrap();
        assert_eq!(list(&conn).unwrap()[0].generation_id, Some(7));
        conn.execute("DELETE FROM generation", []).unwrap();
        assert_eq!(list(&conn).unwrap()[0].generation_id, None);
    }

    #[test]
    fn add_is_idempotent_and_validates() {
        let conn = db();
        conn.execute("INSERT INTO generation (id, text, variant, voice, model, audio) VALUES (7, 't', 'base', 'v', 'm', x'00')", [])
            .unwrap();
        add(&conn, "ref:1", " 42 ", " cálida ", Some(7)).unwrap();
        add(&conn, "ref:1", "42", "", None).unwrap(); // keeps the sample and the label
        add(&conn, "speaker:Vivian", "42", "", None).unwrap();
        let all = list(&conn).unwrap();
        assert_eq!(all.len(), 2);
        assert_eq!((all[0].seed.as_str(), all[0].label.as_str(), all[0].generation_id), ("42", "cálida", Some(7)));
        assert!(add(&conn, "ref:x", "1", "", None).is_err());
        assert!(add(&conn, "speaker:", "1", "", None).is_err());
        assert!(add(&conn, "design", "1", "", None).is_err());
        assert!(add(&conn, "ref:1", "abc", "", None).is_err());
    }

    #[test]
    fn one_default_per_voice() {
        let conn = db();
        add(&conn, "ref:1", "1", "", None).unwrap();
        add(&conn, "ref:1", "2", "", None).unwrap();
        add(&conn, "ref:2", "3", "", None).unwrap();
        set_default(&conn, 1, true).unwrap();
        set_default(&conn, 3, true).unwrap();
        set_default(&conn, 2, true).unwrap();
        let defaults: Vec<_> = list(&conn).unwrap().into_iter().map(|f| f.is_default).collect();
        assert_eq!(defaults, [false, true, true]);
        set_default(&conn, 2, false).unwrap();
        rename(&conn, 2, " cálida ").unwrap();
        let f = &list(&conn).unwrap()[1];
        assert_eq!((f.is_default, f.label.as_str()), (false, "cálida"));
        delete(&conn, 2).unwrap();
        assert_eq!(list(&conn).unwrap().len(), 2);
    }
}
