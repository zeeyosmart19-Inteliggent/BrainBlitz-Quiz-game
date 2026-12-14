"""The skin shop: buy skins with coins, wear the ones you own."""
import json
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from auth import current_account
from db import get_db
from models import Host, OwnedSkin

router = APIRouter()
# id -> {id, pack, rarity, price}, from the skin pack. Prices are decided here, never by the browser.
CATALOG = {c["id"]: c for c in json.loads((Path(__file__).parent / "skin_catalog.json").read_text())}
# Free for everyone, guests included: one friendly common skin from each themed pack
STARTER = ("penguin", "cow", "fox", "octopus", "monkey", "donut", "ghost", "brontosaurus",
           "botty", "zorp", "gnome", "rookie")


def bought_skins(db, account_id):
    return set(db.scalars(select(OwnedSkin.skin_id).where(OwnedSkin.account_id == account_id)))


def allowed_skins(db, account):
    """The skins this person may wear in a game."""
    return set(STARTER) | (bought_skins(db, account.id) if account else set())


class SkinIn(BaseModel):
    skin_id: str = Field(max_length=32)


@router.get("/shop/starter")
def starter():
    """Public: what guests can pick when they join a game."""
    return {"starter": list(STARTER)}


@router.get("/me/skins")
def my_skins(account: Host = Depends(current_account), db: Session = Depends(get_db)):
    owned = sorted(allowed_skins(db, account))
    return {"owned": owned, "bought": sorted(bought_skins(db, account.id)),
            "equipped": account.skin if account.skin in owned else None, "coins": account.coins}


@router.post("/shop/buy")
def buy(body: SkinIn, account: Host = Depends(current_account), db: Session = Depends(get_db)):
    skin = CATALOG.get(body.skin_id)
    if skin is None:
        raise HTTPException(404, "That skin doesn’t exist.")
    if skin["id"] in STARTER or skin["id"] in bought_skins(db, account.id):
        raise HTTPException(409, "You already have that skin.")
    # One statement checks the balance and takes the coins, so two quick clicks can't overspend
    charged = db.execute(update(Host).where(Host.id == account.id, Host.coins >= skin["price"])
                         .values(coins=Host.coins - skin["price"]))
    if charged.rowcount != 1:
        db.rollback()
        missing = skin["price"] - (db.get(Host, account.id).coins or 0)
        raise HTTPException(402, f"You need {missing} more coins for that skin.")
    db.add(OwnedSkin(account_id=account.id, skin_id=skin["id"], price_paid=skin["price"]))
    try:
        db.commit()
    except IntegrityError:          # bought twice at the same moment: the coins go back too
        db.rollback()
        raise HTTPException(409, "You already have that skin.")
    db.refresh(account)
    return {"skin_id": skin["id"], "price": skin["price"], "coins": account.coins}


@router.post("/me/skin")
def wear(body: SkinIn, account: Host = Depends(current_account), db: Session = Depends(get_db)):
    if body.skin_id not in allowed_skins(db, account):
        raise HTTPException(403, "You don’t own that skin yet.")
    account.skin = body.skin_id
    db.commit()
    return {"equipped": account.skin}
