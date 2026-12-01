//! Projects: a text split into ordered segments, each with its own takes (rows in `generation`).
//! There is no `PRAGMA foreign_keys`, so cascades are explicit deletes inside a transaction.

use std::collections::HashSet;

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
        let meta = NewGeneration {
            text: text.into(),
            variant: "base".into(),
            voice: "v".into(),
            model: "m".into(),
            params: "{}".into(),
            segment_id: Some(segment),
        };
        generations::add(conn, &meta, b"RIFF").unwrap().id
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
}
