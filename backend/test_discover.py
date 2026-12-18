"""Discover: public quizzes, ranked by popularity, searchable by quiz or teacher name."""
from test_api import client, clock, make_quiz, question  # noqa: F401
from test_roles import sign_up


def publish(client, teacher, title, visibility="public"):
    body = {"title": title, "cover_color": "#7C3AED", "visibility": visibility, "questions": [question()]}
    return client.post("/quizzes", headers=teacher, json=body).json()["id"]


def play(client, teacher, quiz_id, games=1):
    """Hosts and ends games (3 players, started, then ended) so the quiz has plays."""
    for _ in range(games):
        pin = client.post("/rooms", headers=teacher, json={"quiz_id": quiz_id}).json()["pin"]
        for name in ("Ann", "Ben", "Cat"):
            client.post(f"/rooms/{pin}/join", json={"nickname": name, "avatar": "penguin"})
        assert client.post(f"/rooms/{pin}/start", headers=teacher).status_code == 200
        client.post(f"/rooms/{pin}/end", headers=teacher)


def titles(client, q=""):
    return [item["title"] for item in client.get("/discover", params={"q": q}).json()]


def test_public_only_ranked_by_popularity(client, clock):
    rivera, _ = sign_up(client, "r@example.com", "teacher", "Ms Rivera")
    chen, _ = sign_up(client, "c@example.com", "teacher", "Mr Chen")
    new = publish(client, rivera, "Brand new")
    popular = publish(client, rivera, "Fractions")
    medium = publish(client, chen, "Volcanoes")
    publish(client, chen, "Secret quiz", visibility="private")
    play(client, rivera, popular, games=2)
    play(client, chen, medium, games=1)
    assert titles(client) == ["Fractions", "Volcanoes", "Brand new"]          # no login needed
    top = client.get("/discover").json()[0]
    assert (top["plays"], top["players"], top["teacher"], top["question_count"]) == (2, 6, "Ms Rivera", 1)
    # going private removes it; going public again brings it back
    body = {"title": "Fractions", "cover_color": "#7C3AED", "visibility": "private", "questions": [question()]}
    assert client.put(f"/quizzes/{popular}", headers=rivera, json=body).status_code == 200
    assert "Fractions" not in titles(client)
    client.put(f"/quizzes/{popular}", headers=rivera, json={**body, "visibility": "public"})
    assert titles(client)[0] == "Fractions"


def test_search_by_quiz_or_teacher_name(client):
    rivera, _ = sign_up(client, "r@example.com", "teacher", "Ms Rivera")
    chen, _ = sign_up(client, "c@example.com", "teacher", "Mr Chen")
    publish(client, rivera, "Fractions 101")
    publish(client, chen, "100% Fun_Facts")
    assert titles(client, "fract") == ["Fractions 101"]
    assert titles(client, "RIVERA") == ["Fractions 101"]            # teacher name, any case
    assert titles(client, "chen") == ["100% Fun_Facts"]
    assert titles(client, "nobody") == []
    assert titles(client, "100%") == ["100% Fun_Facts"]             # % is just a character
    assert titles(client, "%") == ["100% Fun_Facts"]
    assert titles(client, "_") == ["100% Fun_Facts"] and titles(client, "F_n") == []
    assert client.get("/discover", params={"q": "x" * 41}).status_code == 422


def test_never_shows_emails_and_unnamed_teachers_are_generic(client):
    anon, _ = sign_up(client, "secret.person@example.com", "teacher")
    publish(client, anon, "Mystery")
    listing = client.get("/discover").text
    assert "secret" not in listing and "example.com" not in listing
    assert client.get("/discover").json()[0]["teacher"] == "A teacher"
    assert titles(client, "secret") == []                           # can't search by email either


def test_everyone_can_see_a_public_quiz_but_only_teachers_get_the_answers(client):
    rivera, _ = sign_up(client, "r@example.com", "teacher", "Ms Rivera")
    chen, _ = sign_up(client, "c@example.com", "teacher", "Mr Chen")
    student, _ = sign_up(client, "s@example.com", "student", "Sam")
    public, private = publish(client, rivera, "Open"), publish(client, rivera, "Closed", "private")
    assert client.get(f"/discover/{public}", headers=chen).json()["questions"][0]["correct_index"] == 1
    for who in ({}, student):                                       # logged out, or a student
        seen = client.get(f"/discover/{public}", headers=who)
        assert seen.status_code == 200 and seen.json()["teacher"] == "Ms Rivera"
        assert seen.json()["questions"][0]["text"] and "correct_index" not in seen.json()["questions"][0]
    assert client.get(f"/discover/{private}", headers=chen).status_code == 404
    assert client.get(f"/discover/{private}").status_code == 404
