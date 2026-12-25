from app.db.seed_business import seed_all, seed_business_db

__all__ = ["seed_business_db", "seed_all"]

if __name__ == "__main__":
    biz_path, meta_path = seed_all(force=True)
    print(f"Seeded business database at {biz_path}")
    print(f"Initialized app metadata database at {meta_path}")
