"""Runs on every container start, after database migrations.

- Adds built-in content that isn't there yet (categories, places to visit, history, numbers,
  feeds, guides). It never overwrites anything editors have changed.
- Creates the first admin from ADMIN_EMAIL / ADMIN_PASSWORD (and optional ADMIN_NAME) if that
  account doesn't exist yet. This is how you get a login on hosts without a shell, such as
  Render's free plan. Once you've signed in, you can delete ADMIN_PASSWORD from the settings.
- Registers the repository photos listed in frontend/public/assets/photos/photos.json.
- With SEED_DEV_SAMPLE=true, adds the labelled sample shops, prices and events once, for testing.
"""

from __future__ import annotations

import os

from sqlalchemy import select

from .auth import hash_password
from .db import SessionLocal
from . import area_places, repo_photos, retention
from .models import AdminUser, Slide
from .seed import dev_sample, seed


def run() -> list[str]:
    done: list[str] = []
    with SessionLocal() as db:
        seed(db)
        from .pilot_starter import prepare_fieldwork
        prepare_fieldwork(db)
        done.append("built-in content checked")
        done += [f"photo {line}" for line in repo_photos.sync(db)]
        done += area_places.sync(db)
        done += area_places.sync_city(db)
        if n := area_places.fill_keys(db):
            done.append(f"search: {n} names spelled by sound")
        gone = retention.run(db)
        if any(gone.values()):
            done.append("retention: deleted " + ", ".join(f"{n} {k}" for k, n in gone.items() if n))
        email = os.environ.get("ADMIN_EMAIL", "").strip().lower()
        password = os.environ.get("ADMIN_PASSWORD", "")
        if email and password:
            if len(password) < 10:
                done.append("ADMIN_PASSWORD is shorter than 10 characters; admin not created")
            elif db.scalar(select(AdminUser.id).where(AdminUser.email == email)):
                done.append(f"admin {email} already exists (password unchanged)")
            else:
                db.add(AdminUser(email=email, name=os.environ.get("ADMIN_NAME", "").strip() or "Admin",
                                 password_hash=hash_password(password), role="admin"))
                db.commit()
                done.append(f"created admin {email}")
        if os.environ.get("SEED_DEV_SAMPLE", "").lower() in ("1", "true", "yes"):
            if db.scalar(select(Slide.id).where(Slide.photo.has(is_static=False))):
                done.append("sample data already present")
            else:
                dev_sample(db)
                done.append("added SAMPLE data for testing")
    return done


if __name__ == "__main__":
    for line in run():
        print("bootstrap:", line)
