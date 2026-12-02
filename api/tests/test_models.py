import pytest
from sqlalchemy.exc import IntegrityError

from app.models import STATUS_ORDER, Company, Offer, OfferStatus


def test_status_order():
    assert [s.value for s in STATUS_ORDER] == [
        "saved",
        "applied",
        "hr_interview",
        "tech_interview",
        "offer",
        "rejected",
        "withdrawn",
    ]


def test_offer_defaults(session):
    c = Company(name="ACME", careers_url="https://acme.pl/kariera")
    session.add(c)
    session.commit()
    o = Offer(company_id=c.id, title="Python Dev", url="https://acme.pl/jobs/1")
    session.add(o)
    session.commit()
    session.refresh(o)
    assert o.status == OfferStatus.saved
    assert o.created_at.tzinfo is not None
    assert o.updated_at.tzinfo is not None
    assert o.applied_at is None
    assert o.cv_document_id is None


def test_offer_url_unique(session):
    c = Company(name="ACME")
    session.add(c)
    session.commit()
    session.add(Offer(company_id=c.id, title="A", url="https://acme.pl/jobs/1"))
    session.commit()
    session.add(Offer(company_id=c.id, title="B", url="https://acme.pl/jobs/1"))
    with pytest.raises(IntegrityError):
        session.commit()


def test_company_name_unique(session):
    session.add(Company(name="ACME"))
    session.commit()
    session.add(Company(name="ACME"))
    with pytest.raises(IntegrityError):
        session.commit()
