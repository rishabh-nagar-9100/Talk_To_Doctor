"""
Supabase Direct PostgreSQL Database Client for TalkToDoctor
Executes real SQL queries against the shared Supabase PostgreSQL instance.
"""
import os
import logging
import psycopg2
from psycopg2.extras import RealDictCursor

logger = logging.getLogger(__name__)

DB_URI = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres.qdnqmejkxzlyhyhrcrix:HanumanJi9100%40@aws-0-ap-south-1.pooler.supabase.com:5432/postgres"
)

class RealPostgresQuery:
    def __init__(self, table_name: str):
        self.table_name = table_name
        self._select_cols = "*"
        self._where_conditions = []
        self._where_params = []
        self._insert_data = None
        self._update_data = None
        self._order_clause = ""
        self._limit_clause = ""

    def select(self, cols="*", count=None):
        if cols and cols != "*":
            self._select_cols = cols
        return self

    def eq(self, column: str, value):
        self._where_conditions.append(f"{column} = %s")
        self._where_params.append(value)
        return self

    def ilike(self, column: str, pattern: str):
        self._where_conditions.append(f"{column} ILIKE %s")
        self._where_params.append(pattern)
        return self

    def in_(self, column: str, values_list: list):
        if values_list:
            placeholders = ", ".join(["%s"] * len(values_list))
            self._where_conditions.append(f"{column} IN ({placeholders})")
            self._where_params.extend(values_list)
        return self

    def order(self, column: str, desc: bool = False):
        direction = "DESC" if desc else "ASC"
        self._order_clause = f" ORDER BY {column} {direction}"
        return self

    def limit(self, count: int):
        self._limit_clause = f" LIMIT {count}"
        return self

    def insert(self, data):
        self._insert_data = data
        return self

    def update(self, data):
        self._update_data = data
        return self

    def execute(self):
        class Result:
            def __init__(self, data=None, count=0):
                self.data = data or []
                self.count = count

        conn = None
        try:
            conn = psycopg2.connect(DB_URI, sslmode='require')
            cur = conn.cursor(cursor_factory=RealDictCursor)

            # HANDLE INSERT
            if self._insert_data is not None:
                data = self._insert_data
                if isinstance(data, dict):
                    keys = list(data.keys())
                    vals = list(data.values())
                    cols = ", ".join(keys)
                    placeholders = ", ".join(["%s"] * len(vals))
                    sql = f"INSERT INTO {self.table_name} ({cols}) VALUES ({placeholders}) RETURNING *;"
                    cur.execute(sql, vals)
                    inserted_rows = cur.fetchall()
                    conn.commit()
                    return Result(data=[dict(r) for r in inserted_rows], count=len(inserted_rows))

            # HANDLE UPDATE
            if self._update_data is not None:
                data = self._update_data
                set_clauses = [f"{k} = %s" for k in data.keys()]
                sql = f"UPDATE {self.table_name} SET {', '.join(set_clauses)}"
                params = list(data.values())

                if self._where_conditions:
                    sql += " WHERE " + " AND ".join(self._where_conditions)
                    params.extend(self._where_params)

                sql += " RETURNING *;"
                cur.execute(sql, params)
                updated_rows = cur.fetchall()
                conn.commit()
                return Result(data=[dict(r) for r in updated_rows], count=len(updated_rows))

            # HANDLE SELECT
            sql = f"SELECT * FROM {self.table_name}"
            if self._where_conditions:
                sql += " WHERE " + " AND ".join(self._where_conditions)
            if self._order_clause:
                sql += self._order_clause
            if self._limit_clause:
                sql += self._limit_clause

            cur.execute(sql, self._where_params)
            rows = cur.fetchall()
            dict_rows = [dict(r) for r in rows]
            return Result(data=dict_rows, count=len(dict_rows))

        except Exception as e:
            logger.error(f"PostgreSQL Execution Error on '{self.table_name}': {e}")
            if conn:
                conn.rollback()
            return Result(data=[], count=0)
        finally:
            if conn:
                conn.close()

class DirectPostgresClient:
    def table(self, table_name: str):
        return RealPostgresQuery(table_name)

supabase_client = DirectPostgresClient()

def get_db():
    return supabase_client
