from app.drive.client import DriveAuthError
from tests.test_offers import make_company, make_offer

PDF = b"%PDF-1.4 test"


def upload(auth_client, data=PDF, filename="cv.pdf", content_type="application/pdf", **form):
    return auth_client.post(
        "/api/documents", files={"file": (filename, data, content_type)}, data=form
    )


def make_document(auth_client, **kwargs):
    r = upload(auth_client, **kwargs)
    assert r.status_code == 201, r.text
    return r.json()


def set_cv(auth_client, offer_id, document_id):
    return auth_client.put(f"/api/offers/{offer_id}/cv", json={"document_id": document_id})


def test_upload_pdf_creates_document(auth_client, fake_drive):
    d = make_document(auth_client)
    assert fake_drive.uploads[0].folder_path == "JobDeck/CV"
    assert fake_drive.uploads[0].data == PDF
    assert d["name"] == "cv.pdf"
    assert d["web_view_link"] == "https://drive/1"
    assert d["offers_count"] == 0


def test_upload_uses_sanitized_custom_name(auth_client, fake_drive):
    d = make_document(auth_client, name="CV Łódź/Backend")
    assert fake_drive.uploads[0].name == "CV Łódź-Backend.pdf"
    assert d["name"] == "CV Łódź-Backend.pdf"


def test_upload_rejects_non_pdf_without_calling_drive(auth_client, fake_drive):
    docx = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    r = upload(auth_client, data=b"PK\x03\x04", filename="cv.docx", content_type=docx)
    assert r.status_code == 415
    assert fake_drive.uploads == []


def test_upload_rejects_fake_pdf_without_calling_drive(auth_client, fake_drive):
    r = upload(auth_client, data=b"not a pdf")
    assert r.status_code == 415
    assert fake_drive.uploads == []


def test_upload_rejects_too_large_without_calling_drive(auth_client, fake_drive):
    r = upload(auth_client, data=b"%PDF" + b"0" * 4 * 1024 * 1024)
    assert r.status_code == 413
    assert fake_drive.uploads == []


def test_drive_auth_error_returns_reauth(auth_client, fake_drive):
    fake_drive.error = DriveAuthError()
    r = upload(auth_client)
    assert r.status_code == 401
    assert r.json()["detail"] == "google_reauth_required"


def test_upload_without_stored_credential_returns_reauth(auth_client):
    r = upload(auth_client)
    assert r.status_code == 401
    assert r.json()["detail"] == "google_reauth_required"


def test_list_documents_newest_first(auth_client, fake_drive):
    first = make_document(auth_client, name="a")
    second = make_document(auth_client, name="b")
    ids = [d["id"] for d in auth_client.get("/api/documents").json()]
    assert ids == [second["id"], first["id"]]


def test_attach_and_detach_cv(auth_client, fake_drive):
    offer = make_offer(auth_client, make_company(auth_client))
    d = make_document(auth_client)

    r = set_cv(auth_client, offer["id"], d["id"])
    assert r.status_code == 200, r.text
    assert r.json()["cv"]["id"] == d["id"]
    assert auth_client.get(f"/api/offers/{offer['id']}").json()["cv"]["id"] == d["id"]

    assert set_cv(auth_client, offer["id"], None).status_code == 200
    assert auth_client.get(f"/api/offers/{offer['id']}").json()["cv"] is None


def test_attach_missing_document_returns_404(auth_client):
    offer = make_offer(auth_client, make_company(auth_client))
    r = set_cv(auth_client, offer["id"], 999)
    assert r.status_code == 404
    assert r.json()["detail"] == "document_not_found"


def test_same_document_on_many_offers(auth_client, fake_drive):
    cid = make_company(auth_client)
    o1 = make_offer(auth_client, cid, url="https://acme.pl/jobs/1")
    o2 = make_offer(auth_client, cid, url="https://acme.pl/jobs/2")
    d = make_document(auth_client)
    set_cv(auth_client, o1["id"], d["id"])
    set_cv(auth_client, o2["id"], d["id"])

    [listed] = auth_client.get("/api/documents").json()
    assert listed["offers_count"] == 2


def test_documents_require_login(client):
    assert client.get("/api/documents").status_code == 401
