"""The skin shop: prices, ownership, and who may wear what."""
from sqlalchemy import select, update

from db import SessionLocal
from models import Host, OwnedSkin
from shop import CATALOG, STARTER
from test_api import client, clock, make_quiz, question  # noqa: F401
from test_roles import sign_up


def give(email, coins):
    with SessionLocal() as db:
        db.execute(update(Host).where(Host.email == email).values(coins=coins))
        db.commit()


def coins(client, who):
    return client.get("/me", headers=who).json()["coins"]


def test_catalog_matches_the_pack():
    assert len(CATALOG) == 241 and set(STARTER) <= set(CATALOG)
    assert {c["price"] for c in CATALOG.values()} == {20, 30, 45, 60, 75, 90, 100}
    assert client_free_skins_are_commons()


def client_free_skins_are_commons():
    return all(CATALOG[i]["rarity"] == "common" for i in STARTER)


def test_buying(client):
    sam, _ = sign_up(client, "sam@example.com", "student", "Sam")
    assert client.post("/shop/buy", json={"skin_id": "dragon"}).status_code == 401
    # not enough coins: nothing is taken, nothing is given
    give("sam@example.com", 10)
    r = client.post("/shop/buy", headers=sam, json={"skin_id": "dragon"})        # dragon is Epic, 60
    assert r.status_code == 402 and "50 more coins" in r.json()["detail"]
    assert coins(client, sam) == 10 and "dragon" not in client.get("/me/skins", headers=sam).json()["owned"]
    # enough coins
    give("sam@example.com", 100)
    r = client.post("/shop/buy", headers=sam, json={"skin_id": "dragon"})
    assert r.status_code == 200 and r.json() == {"skin_id": "dragon", "price": 60, "coins": 40}
    assert "dragon" in client.get("/me/skins", headers=sam).json()["owned"]
    # again: refused, and not charged twice
    assert client.post("/shop/buy", headers=sam, json={"skin_id": "dragon"}).status_code == 409
    assert coins(client, sam) == 40
    # starter skins are free, unknown ids don't exist, and a made-up price is ignored
    assert client.post("/shop/buy", headers=sam, json={"skin_id": STARTER[0]}).status_code == 409
    assert client.post("/shop/buy", headers=sam, json={"skin_id": "not-a-skin"}).status_code == 404
    give("sam@example.com", 100)
    assert client.post("/shop/buy", headers=sam, json={"skin_id": "wolf", "price": 1}).json()["price"] == 60


def test_the_database_refuses_a_double_sale(client):
    sign_up(client, "sam@example.com", "student", "Sam")
    with SessionLocal() as db:
        sam = db.scalar(select(Host).where(Host.email == "sam@example.com"))
        db.add(OwnedSkin(account_id=sam.id, skin_id="dragon", price_paid=60)); db.commit()
        db.add(OwnedSkin(account_id=sam.id, skin_id="dragon", price_paid=60))
        try:
            db.commit(); assert False, "should have been refused"
        except Exception as error:
            assert "UNIQUE" in str(error).upper()


def test_wearing_a_skin_and_joining_with_it(client):
    teacher, _ = sign_up(client, "t@example.com", "teacher", "Ms Rivera")
    sam, _ = sign_up(client, "sam@example.com", "student", "Sam")
    kim, _ = sign_up(client, "kim@example.com", "student", "Kim")
    quiz = make_quiz(client, teacher, [question()])
    pin = client.post("/rooms", headers=teacher, json={"quiz_id": quiz}).json()["pin"]
    join = lambda name, avatar, who=None: client.post(f"/rooms/{pin}/join", headers=who or {}, json={"nickname": name, "avatar": avatar})
    # a skin you don't own can't be worn, by a guest or a logged-in student
    assert join("Guest", "dragon").status_code == 403
    assert join("Sam1", "dragon", sam).status_code == 403
    assert client.post("/me/skin", headers=sam, json={"skin_id": "dragon"}).status_code == 403
    # starter skins and old-style emoji are fine for anyone
    assert join("Guest", STARTER[0]).status_code == 201 and join("Guest2", "🐸").status_code == 201
    # buy it, wear it, join with it
    give("sam@example.com", 100)
    client.post("/shop/buy", headers=sam, json={"skin_id": "dragon"})
    assert client.post("/me/skin", headers=sam, json={"skin_id": "dragon"}).json() == {"equipped": "dragon"}
    assert client.get("/me", headers=sam).json()["skin"] == "dragon"
    assert join("Sam", "dragon", sam).status_code == 201
    # Sam's purchase is not Kim's
    assert join("Kim", "dragon", kim).status_code == 403 and join("Kim", "dragon").status_code == 403
    # teachers have a shop too
    give("t@example.com", 30)
    assert client.post("/shop/buy", headers=teacher, json={"skin_id": "ninja"}).status_code == 200
    assert client.get("/shop/starter").json()["starter"] == list(STARTER)
