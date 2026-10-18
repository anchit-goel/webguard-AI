"""Disposable SQLite examples for the loopback demo; contains only dummy data."""

import sqlite3
from contextlib import closing


def search_products(value, *, parameterized):
    # Each request gets a fresh in-memory database, never a real database file.
    with closing(sqlite3.connect(":memory:")) as connection:
        connection.execute("CREATE TABLE products (name TEXT NOT NULL)")
        connection.executemany(
            "INSERT INTO products (name) VALUES (?)",
            [("webguardtest",), ("O'Reilly notebook",)],
        )
        connection.commit()
        connection.execute("PRAGMA query_only = ON")
        try:
            if parameterized:
                rows = connection.execute(
                    "SELECT name FROM products WHERE name = ?", (value,)
                ).fetchall()
            else:
                # Deliberately unsafe construction, for this local lab only.
                rows = connection.execute(
                    f"SELECT name FROM products WHERE name = '{value}'"
                ).fetchall()
        except sqlite3.Error as error:
            return 500, {
                "error": getattr(error, "sqlite_errorname", "SQLITE_ERROR"),
                "message": str(error),
            }
        return 200, {"products": [row[0] for row in rows]}
