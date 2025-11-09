from fastapi import FastAPI, APIRouter, HTTPException, Response
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime
import pandas as pd
from io import BytesIO

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Define Models
class Item(BaseModel):
    name: str
    quantity: float
    rate: float
    amount: float

class Bill(BaseModel):
    bill_number: str
    date: str
    customer_name: str
    customer_phone: Optional[str] = ""
    items: List[Item]
    basket: float = 0
    luggage: float = 0
    sub_total: float
    total: float
    old_balance: float = 0
    paid_amount: float = 0
    balance_due: float
    created_at: datetime = Field(default_factory=datetime.utcnow)

class BillCreate(BaseModel):
    date: str
    customer_name: str
    customer_phone: Optional[str] = ""
    items: List[Item]
    basket: float = 0
    luggage: float = 0
    sub_total: float
    total: float
    old_balance: float = 0
    paid_amount: float = 0
    balance_due: float

class Customer(BaseModel):
    name: str
    phone: str
    total_bills: int = 0
    total_amount: float = 0
    last_bill_date: Optional[datetime] = None

# Helper function to get next bill number
async def get_next_bill_number():
    counter = await db.counters.find_one({"_id": "bill_counter"})
    if not counter:
        await db.counters.insert_one({"_id": "bill_counter", "sequence_value": 1})
        return "0001"
    
    new_value = counter["sequence_value"] + 1
    await db.counters.update_one(
        {"_id": "bill_counter"},
        {"$set": {"sequence_value": new_value}}
    )
    return str(new_value).zfill(4)

# Routes
@api_router.get("/")
async def root():
    return {"message": "Billing API is running"}

@api_router.get("/bills/next-number")
async def get_next_number():
    counter = await db.counters.find_one({"_id": "bill_counter"})
    if not counter:
        return {"bill_number": "0001"}
    next_num = counter["sequence_value"] + 1
    return {"bill_number": str(next_num).zfill(4)}

@api_router.post("/bills")
async def create_bill(bill_data: BillCreate):
    try:
        bill_number = await get_next_bill_number()
        
        bill_dict = bill_data.model_dump()
        bill_dict["bill_number"] = bill_number
        bill_dict["created_at"] = datetime.utcnow()
        
        result = await db.bills.insert_one(bill_dict)
        
        # Update customer record
        customer = await db.customers.find_one({"name": bill_data.customer_name})
        if customer:
            await db.customers.update_one(
                {"name": bill_data.customer_name},
                {
                    "$inc": {"total_bills": 1, "total_amount": bill_data.total},
                    "$set": {"last_bill_date": datetime.utcnow()}
                }
            )
        else:
            new_customer = {
                "name": bill_data.customer_name,
                "phone": bill_data.customer_phone or "",
                "total_bills": 1,
                "total_amount": bill_data.total,
                "last_bill_date": datetime.utcnow()
            }
            await db.customers.insert_one(new_customer)
        
        bill_dict["_id"] = str(result.inserted_id)
        return bill_dict
    except Exception as e:
        logger.error(f"Error creating bill: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/bills")
async def get_bills(limit: int = 100, skip: int = 0, search: Optional[str] = None):
    try:
        query = {}
        if search:
            query = {
                "$or": [
                    {"bill_number": {"$regex": search, "$options": "i"}},
                    {"customer_name": {"$regex": search, "$options": "i"}}
                ]
            }
        
        bills = await db.bills.find(query).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
        
        for bill in bills:
            bill["_id"] = str(bill["_id"])
        
        return bills
    except Exception as e:
        logger.error(f"Error fetching bills: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/bills/{bill_id}")
async def get_bill(bill_id: str):
    try:
        from bson import ObjectId
        bill = await db.bills.find_one({"_id": ObjectId(bill_id)})
        if not bill:
            raise HTTPException(status_code=404, detail="Bill not found")
        bill["_id"] = str(bill["_id"])
        return bill
    except Exception as e:
        logger.error(f"Error fetching bill: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/customers")
async def get_customers(search: Optional[str] = None):
    try:
        query = {}
        if search:
            query = {"name": {"$regex": search, "$options": "i"}}
        
        customers = await db.customers.find(query).sort("name", 1).to_list(1000)
        
        for customer in customers:
            customer["_id"] = str(customer["_id"])
        
        return customers
    except Exception as e:
        logger.error(f"Error fetching customers: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/customers/{customer_name}/bills")
async def get_customer_bills(customer_name: str):
    try:
        bills = await db.bills.find({"customer_name": customer_name}).sort("created_at", -1).to_list(1000)
        
        for bill in bills:
            bill["_id"] = str(bill["_id"])
        
        return bills
    except Exception as e:
        logger.error(f"Error fetching customer bills: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/export/csv")
async def export_bills_csv():
    try:
        bills = await db.bills.find().sort("created_at", -1).to_list(10000)
        
        # Flatten the data for CSV
        flat_bills = []
        for bill in bills:
            for idx, item in enumerate(bill.get("items", [])):
                flat_bills.append({
                    "Bill Number": bill.get("bill_number"),
                    "Date": bill.get("date"),
                    "Customer Name": bill.get("customer_name"),
                    "Customer Phone": bill.get("customer_phone", ""),
                    "Item Name": item.get("name"),
                    "Quantity": item.get("quantity"),
                    "Rate": item.get("rate"),
                    "Amount": item.get("amount"),
                    "Basket": bill.get("basket", 0) if idx == 0 else "",
                    "Luggage": bill.get("luggage", 0) if idx == 0 else "",
                    "Sub Total": bill.get("sub_total") if idx == 0 else "",
                    "Total": bill.get("total") if idx == 0 else "",
                    "Old Balance": bill.get("old_balance", 0) if idx == 0 else "",
                    "Paid Amount": bill.get("paid_amount", 0) if idx == 0 else "",
                    "Balance Due": bill.get("balance_due") if idx == 0 else ""
                })
        
        df = pd.DataFrame(flat_bills)
        
        # Create CSV in memory
        output = BytesIO()
        df.to_csv(output, index=False)
        output.seek(0)
        
        return Response(
            content=output.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=bills_export.csv"}
        )
    except Exception as e:
        logger.error(f"Error exporting bills: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/export/excel")
async def export_bills_excel():
    try:
        bills = await db.bills.find().sort("created_at", -1).to_list(10000)
        
        # Flatten the data for Excel
        flat_bills = []
        for bill in bills:
            for idx, item in enumerate(bill.get("items", [])):
                flat_bills.append({
                    "Bill Number": bill.get("bill_number"),
                    "Date": bill.get("date"),
                    "Customer Name": bill.get("customer_name"),
                    "Customer Phone": bill.get("customer_phone", ""),
                    "Item Name": item.get("name"),
                    "Quantity": item.get("quantity"),
                    "Rate": item.get("rate"),
                    "Amount": item.get("amount"),
                    "Basket": bill.get("basket", 0) if idx == 0 else "",
                    "Luggage": bill.get("luggage", 0) if idx == 0 else "",
                    "Sub Total": bill.get("sub_total") if idx == 0 else "",
                    "Total": bill.get("total") if idx == 0 else "",
                    "Old Balance": bill.get("old_balance", 0) if idx == 0 else "",
                    "Paid Amount": bill.get("paid_amount", 0) if idx == 0 else "",
                    "Balance Due": bill.get("balance_due") if idx == 0 else ""
                })
        
        df = pd.DataFrame(flat_bills)
        
        # Create Excel in memory
        output = BytesIO()
        with pd.ExcelWriter(output, engine='openpyxl') as writer:
            df.to_excel(writer, index=False, sheet_name='Bills')
        output.seek(0)
        
        return Response(
            content=output.getvalue(),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=bills_export.xlsx"}
        )
    except Exception as e:
        logger.error(f"Error exporting bills: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
