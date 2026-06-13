"""
Database setup for GradeLens using SQLite with aiosqlite.
Provides async connection management and schema initialization.
"""

import sqlite3
import os
from pathlib import Path
from typing import AsyncGenerator

import aiosqlite

# Database file lives next to this file
DB_DIR = Path(__file__).resolve().parent
DB_PATH = DB_DIR / "gradelens.db"


async def get_db() -> AsyncGenerator[aiosqlite.Connection, None]:
    async with aiosqlite.connect(str(DB_PATH)) as conn:
        conn.row_factory = sqlite3.Row
        await conn.execute("PRAGMA journal_mode=WAL")
        await conn.execute("PRAGMA foreign_keys=ON")
        yield conn


async def init_db():
    """Create all tables if they do not already exist."""
    async with aiosqlite.connect(str(DB_PATH)) as conn:
        conn.row_factory = sqlite3.Row
        await conn.execute("PRAGMA journal_mode=WAL")
        await conn.execute("PRAGMA foreign_keys=ON")
        await conn.executescript("""
            CREATE TABLE IF NOT EXISTS school_exams (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                exam_name TEXT NOT NULL,
                academic_year TEXT NOT NULL,
                semester TEXT NOT NULL,
                grade TEXT NOT NULL,
                exam_type TEXT NOT NULL,
                baseline_exam_id INTEGER,
                score_mode TEXT DEFAULT 'assigned',
                student_count INTEGER DEFAULT 0,
                class_count INTEGER DEFAULT 0,
                has_score_lines INTEGER DEFAULT 1,
                has_progress INTEGER DEFAULT 0,
                import_time TEXT NOT NULL DEFAULT (datetime('now','localtime')),
                FOREIGN KEY (baseline_exam_id) REFERENCES school_exams(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS school_students (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                exam_id INTEGER NOT NULL,
                class_no INTEGER NOT NULL,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                first_choice TEXT,
                language TEXT NOT NULL,
                combo TEXT,
                score_yuwen REAL,
                score_math REAL,
                score_english REAL,
                score_japanese REAL,
                score_physics REAL,
                score_history REAL,
                score_chem_raw REAL,
                score_chem_assigned REAL,
                score_bio_raw REAL,
                score_bio_assigned REAL,
                score_pol_raw REAL,
                score_pol_assigned REAL,
                score_geo_raw REAL,
                score_geo_assigned REAL,
                FOREIGN KEY (exam_id) REFERENCES school_exams(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS gaokao_exams (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                cohort_year TEXT NOT NULL,
                student_count INTEGER DEFAULT 0,
                class_count INTEGER DEFAULT 0,
                import_time TEXT NOT NULL DEFAULT (datetime('now','localtime'))
            );

            CREATE TABLE IF NOT EXISTS gaokao_students (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                exam_id INTEGER NOT NULL,
                class_no INTEGER NOT NULL,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                first_choice TEXT NOT NULL,
                combo TEXT,
                language TEXT NOT NULL,
                score_yuwen REAL,
                score_math REAL,
                score_foreign REAL,
                score_physics REAL,
                score_history REAL,
                score_chemistry REAL,
                score_biology REAL,
                score_politics REAL,
                score_geography REAL,
                score_art REAL,
                score_zhongkao REAL,
                FOREIGN KEY (exam_id) REFERENCES gaokao_exams(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS score_lines (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                exam_type TEXT NOT NULL,
                exam_id INTEGER NOT NULL,
                category TEXT NOT NULL,
                te_kong_xian REAL,
                benke_culture REAL,
                benke_art REAL,
                zhuanke_culture REAL,
                zhuanke_art REAL
            );

            CREATE TABLE IF NOT EXISTS teacher_assignments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                exam_type TEXT NOT NULL,
                exam_id INTEGER NOT NULL,
                class_no INTEGER NOT NULL,
                class_type TEXT,
                head_teacher TEXT,
                teacher_yuwen TEXT,
                teacher_math TEXT,
                teacher_english TEXT,
                teacher_japanese TEXT,
                teacher_physics TEXT,
                teacher_history TEXT,
                teacher_politics TEXT,
                teacher_geography TEXT,
                teacher_chemistry TEXT,
                teacher_biology TEXT
            );
        """)
        await conn.commit()
