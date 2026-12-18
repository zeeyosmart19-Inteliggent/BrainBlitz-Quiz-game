"""Teacher and student accounts: who can do what, and whose progress is whose."""
from sqlalchemy import create_engine, inspect, text

from test_api import account, client, clock, make_quiz, question, until  # noqa: F401
from test_results_security import close, connect, fresh_limits  # noqa: F401


def sign_up(client, email, role, name=None):
    body = {"email": email, "password": "correct horse", "role": role, "name": name}
    assert client.post("/signup", json=body).status_code == 201
    login = client.post("/login", json={"email": email, "password": "correct horse"}).json()
    return {"Authorization": f"Bearer {login['access_token']}"}, login


def test_roles_and_names(client):
    teacher, login = sign_up(client, "t@example.com", "teacher", "Ms Rivera")
    assert (login["role"], login["name"]) == ("teacher", "Ms Rivera")
    student, login = sign_up(client, "s@example.com", "student", "  Sam   Lee ")
    assert (login["role"], login["name"]) == ("student", "Sam Lee")
    # no role given = teacher (the original behaviour); a made-up role is refused
    assert client.post("/signup", json={"email": "o@example.com", "password": "correct horse"}).json()["role"] == "teacher"
    bad = client.post("/signup", json={"email": "x@example.com", "password": "correct horse", "role": "admin"})
    assert bad.status_code == 422 and "correct horse" not in bad.text
    assert client.get("/me", headers=student).json()["role"] == "student"


def test_students_cannot_use_teacher_endpoints_and_the_reverse(client):
    teacher, _ = sign_up(client, "t@example.com", "teacher")
    student, _ = sign_up(client, "s@example.com", "student")
    assert client.post("/quizzes", headers=student, json={}).status_code == 403
    assert client.get("/quizzes", headers=student).status_code == 403
    quiz = make_quiz(client, teacher, [question()])
    assert client.post("/rooms", headers=student, json={"quiz_id": quiz}).status_code == 403
    assert client.get("/me/games", headers=student).status_code == 403
    assert client.get("/me/progress", headers=teacher).status_code == 403
    assert client.get("/me/progress").status_code == 401


def test_a_students_progress_is_saved_and_private(client, clock):
    teacher, _ = sign_up(client, "t@example.com", "teacher")
    sam, _ = sign_up(client, "sam@example.com", "student", "Sam")
    kim, _ = sign_up(client, "kim@example.com", "student", "Kim")
    quiz = make_quiz(client, teacher, [question(text=f"Q{i}") for i in range(2)])
    pin = client.post("/rooms", headers=teacher, json={"quiz_id": quiz}).json()["pin"]
    join = lambda name, headers=None: client.post(f"/rooms/{pin}/join", headers=headers or {},
                                                  json={"nickname": name, "avatar": "🐸"}).json()["player_id"]
    ids = [join("Sam", sam), join("Guest"), join("Teach", teacher)]   # a guest and a teacher can play too
    host = connect(client, pin, {"token": teacher["Authorization"].split()[1]})
    sockets = [connect(client, pin, {"player_id": i}) for i in ids]
    client.post(f"/rooms/{pin}/start", headers=teacher)
    for number in range(2):
        for socket, pick in zip(sockets, (1, 0, 0)):          # only Sam is right
            socket.send_json({"type": "answer_submitted", "chosen_index": pick})
        until(host, "reveal")
        if number == 0:
            client.post(f"/rooms/{pin}/next", headers=teacher)
    assert client.post(f"/rooms/{pin}/end", headers=teacher).json()["game_result_id"]
    close(host, *sockets)
    # ending twice can't pay twice
    assert client.post(f"/rooms/{pin}/end", headers=teacher).status_code >= 400

    mine = client.get("/me/progress", headers=sam).json()
    assert mine["games_played"] == 1 and mine["wins"] == 1 and mine["avg_accuracy"] == 100
    assert mine["recent"][0]["rank"] == 1 and mine["recent"][0]["players"] == 3
    assert mine["total_points"] > 0 and mine["level"] == 2 and mine["xp_into_level"] == 0
    assert "player_id" not in str(mine)
    # another student sees none of it
    assert client.get("/me/progress", headers=kim).json()["games_played"] == 0
    # the teacher's list shows the game
    assert client.get("/me/games", headers=teacher).json()["games"][0]["players"] == 3


def test_old_databases_get_the_new_columns(tmp_path, monkeypatch):
    import main
    engine = create_engine(f"sqlite:///{tmp_path}/old.db")
    with engine.begin() as c:
        c.execute(text("CREATE TABLE hosts (id INTEGER PRIMARY KEY, email VARCHAR(254), password_hash VARCHAR, created_at DATETIME)"))
        c.execute(text("INSERT INTO hosts (email, password_hash) VALUES ('a@b.co', 'x')"))
        c.execute(text("CREATE TABLE players (id VARCHAR(36) PRIMARY KEY)"))
    monkeypatch.setattr(main, "engine", engine)
    main.add_missing_columns()
    main.add_missing_columns()                     # safe to run twice
    assert {"role", "name"} <= {c["name"] for c in inspect(engine).get_columns("hosts")}
    assert "account_id" in {c["name"] for c in inspect(engine).get_columns("players")}
    with engine.connect() as c:
        assert c.execute(text("SELECT role FROM hosts")).scalar() == "teacher"


def test_coins_for_the_teacher_and_each_logged_in_student(client, clock):
    teacher, _ = sign_up(client, "t@example.com", "teacher")
    sam, _ = sign_up(client, "sam@example.com", "student", "Sam")
    kim, _ = sign_up(client, "kim@example.com", "student", "Kim")
    assert client.get("/me", headers=sam).json()["coins"] == 0
    quiz = make_quiz(client, teacher, [question()])
    pin = client.post("/rooms", headers=teacher, json={"quiz_id": quiz}).json()["pin"]
    join = lambda name, headers=None: client.post(f"/rooms/{pin}/join", headers=headers or {},
                                                  json={"nickname": name, "avatar": "🐸"}).json()["player_id"]
    ids = [join("Sam", sam), join("Guest"), join("Kim", kim)]
    host = connect(client, pin, {"token": teacher["Authorization"].split()[1]})
    sockets = [connect(client, pin, {"player_id": i}) for i in ids]
    client.post(f"/rooms/{pin}/start", headers=teacher)
    for socket in sockets:
        socket.send_json({"type": "answer_submitted", "chosen_index": 1})
    until(host, "reveal")
    assert client.get("/me", headers=sam).json()["coins"] == 0      # nothing until the game ends
    client.post(f"/rooms/{pin}/end", headers=teacher)
    close(host, *sockets)
    for who in (teacher, sam, kim):
        assert 50 <= client.get("/me", headers=who).json()["coins"] <= 100
    game = client.get("/me/progress", headers=sam).json()["recent"][0]
    assert game["coins"] == client.get("/me", headers=sam).json()["coins"]
    assert client.get("/me/games", headers=teacher).json()["games"][0]["coins"] == client.get("/me", headers=teacher).json()["coins"]
    # the results call reports only the caller's own coins; a guest has none
    assert client.get(f"/rooms/{pin}/results", headers={"X-Player-Id": ids[0]}).json()["coins"] == game["coins"]
    assert client.get(f"/rooms/{pin}/results", headers={"X-Player-Id": ids[1]}).json()["coins"] is None
    assert 50 <= client.get(f"/rooms/{pin}/results", headers=teacher).json()["coins"] <= 100


def test_anyone_can_host_as_a_guest_and_guests_can_publish(client):
    login = client.post("/guest").json()
    guest = {"Authorization": f"Bearer {login['access_token']}"}
    assert login["role"] == "teacher" and login["name"] == "Guest"
    assert client.get("/me", headers=guest).json()["role"] == "teacher"
    body = {"title": "Mine", "cover_color": "#112233", "visibility": "public", "questions": [question()]}
    quiz = client.post("/quizzes", headers=guest, json=body).json()
    assert quiz["visibility"] == "public"                          # guests can share to Discovery too
    pin = client.post("/rooms", headers=guest, json={"quiz_id": quiz["id"]}).json()["pin"]
    assert client.post(f"/rooms/{pin}/join", json={"nickname": "Ann", "avatar": "🐸"}).status_code == 201
    assert client.post("/login", json={"email": client.get("/me", headers=guest).json()["email"],
                                       "password": "anything at all"}).status_code in (401, 422)   # nobody can log in to a guest
