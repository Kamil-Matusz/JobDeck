from datetime import datetime

from sqlmodel import select

from app.models import StatusChange


def make_company(auth_client, name="ACME"):
    return auth_client.post("/api/companies", json={"name": name}).json()["id"]


def make_offer(auth_client, company_id, url="https://acme.pl/jobs/1", title="Python Dev", **extra):
    r = auth_client.post(
        "/api/offers", json={"company_id": company_id, "title": title, "url": url, **extra}
    )
    assert r.status_code == 201, r.text
    return r.json()


def history(auth_client, offer_id):
    return [
        (h["from_status"], h["to_status"])
        for h in auth_client.get(f"/api/offers/{offer_id}").json()["history"]
    ]


def set_status(auth_client, offer_id, status):
    return auth_client.patch(f"/api/offers/{offer_id}/status", json={"status": status})


def test_create_offer_returns_read(auth_client):
    cid = make_company(auth_client)
    o = make_offer(auth_client, cid, salary_text="20k", work_mode="remote", source="justjoin")
    assert o["company_name"] == "ACME"
    assert o["status"] == "saved"
    assert o["work_mode"] == "remote"
    assert o["salary_text"] == "20k"
    assert o["applied_at"] is None


def test_create_offer_records_initial_history(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    assert history(auth_client, o["id"]) == [(None, "saved")]


def test_duplicate_url_returns_existing_id(auth_client):
    cid = make_company(auth_client)
    first = make_offer(auth_client, cid)
    r = auth_client.post(
        "/api/offers", json={"company_id": cid, "title": "Inna", "url": "https://acme.pl/jobs/1"}
    )
    assert r.status_code == 409
    assert r.json() == {"detail": "offer_exists", "existing_offer_id": first["id"]}


def test_patch_to_duplicate_url_409(auth_client):
    cid = make_company(auth_client)
    first = make_offer(auth_client, cid, url="https://acme.pl/jobs/1")
    second = make_offer(auth_client, cid, url="https://acme.pl/jobs/2")
    r = auth_client.patch(f"/api/offers/{second['id']}", json={"url": "https://acme.pl/jobs/1"})
    assert r.status_code == 409
    assert r.json()["existing_offer_id"] == first["id"]


def test_patch_same_url_is_not_duplicate(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    r = auth_client.patch(f"/api/offers/{o['id']}", json={"url": o["url"], "notes": "x"})
    assert r.status_code == 200
    assert r.json()["notes"] == "x"


def test_url_must_be_http(auth_client):
    cid = make_company(auth_client)
    r = auth_client.post("/api/offers", json={"company_id": cid, "title": "Dev", "url": "ftp://x"})
    assert r.status_code == 422


def test_create_with_unknown_company_404(auth_client):
    r = auth_client.post(
        "/api/offers", json={"company_id": 999, "title": "Dev", "url": "https://x.pl"}
    )
    assert r.status_code == 404
    assert r.json()["detail"] == "company_not_found"


def test_filter_by_status_and_q(auth_client):
    acme = make_company(auth_client, "ACME")
    beta = make_company(auth_client, "Beta")
    a = make_offer(auth_client, acme, url="https://acme.pl/1", title="Backend")
    b = make_offer(auth_client, beta, url="https://beta.pl/1", title="Frontend")
    set_status(auth_client, b["id"], "applied")

    ids = lambda params: [o["id"] for o in auth_client.get("/api/offers", params=params).json()]  # noqa: E731
    assert ids({"q": "acme"}) == [a["id"]]
    assert ids({"q": "FRONT"}) == [b["id"]]
    assert ids({"status": "applied"}) == [b["id"]]
    assert ids({"company_id": acme}) == [a["id"]]
    assert ids({"q": "%"}) == []


def test_list_sorted_by_updated_at_desc(auth_client):
    cid = make_company(auth_client)
    a = make_offer(auth_client, cid, url="https://acme.pl/1")
    b = make_offer(auth_client, cid, url="https://acme.pl/2")
    assert [o["id"] for o in auth_client.get("/api/offers").json()] == [b["id"], a["id"]]
    set_status(auth_client, a["id"], "applied")
    assert [o["id"] for o in auth_client.get("/api/offers").json()] == [a["id"], b["id"]]


def test_status_change_appends_history_and_sets_applied_at(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    first = set_status(auth_client, o["id"], "applied").json()["applied_at"]
    assert first is not None
    set_status(auth_client, o["id"], "hr_interview")
    again = set_status(auth_client, o["id"], "applied").json()
    assert again["applied_at"] == first
    assert history(auth_client, o["id"]) == [
        (None, "saved"),
        ("saved", "applied"),
        ("applied", "hr_interview"),
        ("hr_interview", "applied"),
    ]


def test_same_status_is_noop(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    r = set_status(auth_client, o["id"], "saved")
    assert r.status_code == 200
    assert history(auth_client, o["id"]) == [(None, "saved")]


def test_invalid_status_422(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    assert set_status(auth_client, o["id"], "hired").status_code == 422


def test_patch_cannot_change_status(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    r = auth_client.patch(f"/api/offers/{o['id']}", json={"status": "applied"})
    assert r.status_code == 200
    assert r.json()["status"] == "saved"


def test_patch_null_title_422(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    assert auth_client.patch(f"/api/offers/{o['id']}", json={"title": None}).status_code == 422


def test_detail_has_no_cv_by_default(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    detail = auth_client.get(f"/api/offers/{o['id']}").json()
    assert detail["cv"] is None
    assert detail["company_name"] == "ACME"


def test_delete_removes_history(auth_client, session):
    o = make_offer(auth_client, make_company(auth_client))
    set_status(auth_client, o["id"], "applied")
    assert auth_client.delete(f"/api/offers/{o['id']}").status_code == 204
    assert auth_client.get(f"/api/offers/{o['id']}").status_code == 404
    assert session.exec(select(StatusChange)).all() == []


def test_unknown_offer_404(auth_client):
    assert auth_client.get("/api/offers/999").status_code == 404
    assert auth_client.patch("/api/offers/999", json={"notes": "x"}).status_code == 404
    assert set_status(auth_client, 999, "applied").status_code == 404
    assert auth_client.delete("/api/offers/999").status_code == 404


def archive(auth_client, offer_id):
    return auth_client.post(f"/api/offers/{offer_id}/archive")


def test_archive_finished_offer(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    set_status(auth_client, o["id"], "rejected")
    r = archive(auth_client, o["id"])
    assert r.status_code == 200
    assert datetime.fromisoformat(r.json()["archived_at"]).tzinfo is not None
    assert r.json()["status"] == "rejected"


def test_archive_active_offer_409(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    set_status(auth_client, o["id"], "applied")
    r = archive(auth_client, o["id"])
    assert r.status_code == 409
    assert r.json()["detail"] == "offer_not_finished"
    assert auth_client.get(f"/api/offers/{o['id']}").json()["archived_at"] is None


def test_archive_twice_keeps_timestamp(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    set_status(auth_client, o["id"], "withdrawn")
    first = archive(auth_client, o["id"]).json()["archived_at"]
    assert archive(auth_client, o["id"]).json()["archived_at"] == first


def test_archive_missing_404(auth_client):
    assert archive(auth_client, 999).status_code == 404


def test_list_hides_archived_by_default(auth_client):
    cid = make_company(auth_client)
    kept = make_offer(auth_client, cid, url="https://acme.pl/jobs/1")
    gone = make_offer(auth_client, cid, url="https://acme.pl/jobs/2")
    set_status(auth_client, gone["id"], "rejected")
    archive(auth_client, gone["id"])
    assert [o["id"] for o in auth_client.get("/api/offers").json()] == [kept["id"]]
    ids = {o["id"] for o in auth_client.get("/api/offers?include_archived=true").json()}
    assert ids == {kept["id"], gone["id"]}


def test_unarchive(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    set_status(auth_client, o["id"], "rejected")
    archive(auth_client, o["id"])
    r = auth_client.post(f"/api/offers/{o['id']}/unarchive")
    assert r.status_code == 200
    assert r.json()["archived_at"] is None


def test_archive_finished_bulk(auth_client):
    cid = make_company(auth_client)
    rejected = make_offer(auth_client, cid, url="https://acme.pl/jobs/1")
    withdrawn = make_offer(auth_client, cid, url="https://acme.pl/jobs/2")
    active = make_offer(auth_client, cid, url="https://acme.pl/jobs/3")
    set_status(auth_client, rejected["id"], "rejected")
    set_status(auth_client, withdrawn["id"], "withdrawn")
    r = auth_client.post("/api/offers/archive-finished")
    assert r.status_code == 200
    assert r.json() == {"archived": 2}
    assert [o["id"] for o in auth_client.get("/api/offers").json()] == [active["id"]]
    assert auth_client.post("/api/offers/archive-finished").json() == {"archived": 0}


def test_active_status_unarchives(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    set_status(auth_client, o["id"], "rejected")
    archive(auth_client, o["id"])
    assert set_status(auth_client, o["id"], "withdrawn").json()["archived_at"] is not None
    assert set_status(auth_client, o["id"], "applied").json()["archived_at"] is None


def test_duplicate_url_points_to_archived(auth_client):
    cid = make_company(auth_client)
    o = make_offer(auth_client, cid)
    set_status(auth_client, o["id"], "rejected")
    archive(auth_client, o["id"])
    r = auth_client.post(
        "/api/offers", json={"company_id": cid, "title": "X", "url": "https://acme.pl/jobs/1"}
    )
    assert r.status_code == 409
    assert r.json()["existing_offer_id"] == o["id"]
