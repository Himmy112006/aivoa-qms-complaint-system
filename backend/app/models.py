from sqlalchemy import Column, Integer, String, Text
from app.database import Base

class Complaint(Base):
    __tablename__ = "complaints"

    id = Column(Integer, primary_key=True, index=True)
    complainant_name = Column(String, nullable=True)
    product_name = Column(String, nullable=True)
    product_strength = Column(String, nullable=True)
    batch_number = Column(String, nullable=True)
    mfg_date = Column(String, nullable=True)
    exp_date = Column(String, nullable=True)
    affected_quantity = Column(String, nullable=True)
    description = Column(Text, nullable=True)
    severity_level = Column(String, nullable=True)
    recommended_action = Column(Text, nullable=True)