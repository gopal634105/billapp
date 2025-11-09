#!/usr/bin/env python3
"""
Comprehensive Backend Testing for Baba Flower Mart Billing App
Tests all API endpoints with realistic flower shop data
"""

import requests
import json
import time
from datetime import datetime
import os

# Get backend URL from frontend .env file
def get_backend_url():
    try:
        with open('/app/frontend/.env', 'r') as f:
            for line in f:
                if line.startswith('EXPO_PUBLIC_BACKEND_URL='):
                    return line.split('=')[1].strip()
    except:
        pass
    return "https://bill-share-5.preview.emergentagent.com"

BASE_URL = get_backend_url() + "/api"
print(f"Testing backend at: {BASE_URL}")

# Test data - realistic flower shop items
FLOWER_ITEMS = [
    {"name": "Red Roses", "quantity": 12, "rate": 25.0, "amount": 300.0},
    {"name": "White Lilies", "quantity": 6, "rate": 40.0, "amount": 240.0},
    {"name": "Yellow Tulips", "quantity": 8, "rate": 30.0, "amount": 240.0}
]

CUSTOMERS = [
    {"name": "Priya Sharma", "phone": "9876543210"},
    {"name": "Rajesh Kumar", "phone": "9876543211"},
    {"name": "Anita Patel", "phone": "9876543212"},
    {"name": "Vikram Singh", "phone": "9876543213"}
]

class BillingAPITester:
    def __init__(self):
        self.session = requests.Session()
        self.created_bills = []
        self.test_results = {
            "api_health": False,
            "bill_creation": False,
            "bill_auto_increment": False,
            "fetch_bills": False,
            "search_bills": False,
            "customer_management": False,
            "customer_bills": False,
            "csv_export": False,
            "excel_export": False
        }
        self.errors = []

    def log_error(self, test_name, error):
        error_msg = f"{test_name}: {str(error)}"
        self.errors.append(error_msg)
        print(f"❌ {error_msg}")

    def log_success(self, test_name, message=""):
        print(f"✅ {test_name} {message}")

    def test_api_health(self):
        """Test if API is running"""
        try:
            response = self.session.get(f"{BASE_URL}/")
            if response.status_code == 200:
                data = response.json()
                if "message" in data:
                    self.test_results["api_health"] = True
                    self.log_success("API Health Check", f"- {data['message']}")
                    return True
            self.log_error("API Health Check", f"Unexpected response: {response.status_code}")
            return False
        except Exception as e:
            self.log_error("API Health Check", e)
            return False

    def test_bill_creation_and_auto_increment(self):
        """Test bill creation with auto-increment functionality"""
        try:
            # Get next bill number first
            response = self.session.get(f"{BASE_URL}/bills/next-number")
            if response.status_code != 200:
                self.log_error("Get Next Bill Number", f"Status: {response.status_code}")
                return False
            
            next_number_data = response.json()
            expected_bill_number = next_number_data.get("bill_number")
            self.log_success("Get Next Bill Number", f"- Next: {expected_bill_number}")

            # Create multiple bills to test auto-increment
            for i, customer in enumerate(CUSTOMERS):
                bill_data = {
                    "date": datetime.now().strftime("%Y-%m-%d"),
                    "customer_name": customer["name"],
                    "customer_phone": customer["phone"],
                    "items": FLOWER_ITEMS[:2] if i % 2 == 0 else FLOWER_ITEMS[1:],
                    "basket": 10.0,
                    "luggage": 5.0,
                    "sub_total": 540.0,
                    "total": 555.0,
                    "old_balance": 0.0,
                    "paid_amount": 500.0,
                    "balance_due": 55.0
                }

                response = self.session.post(f"{BASE_URL}/bills", json=bill_data)
                
                if response.status_code == 200:
                    bill = response.json()
                    self.created_bills.append(bill)
                    
                    # Verify bill number auto-increment
                    if i == 0 and bill.get("bill_number") == expected_bill_number:
                        self.test_results["bill_auto_increment"] = True
                        self.log_success("Bill Auto-increment", f"- Bill #{bill['bill_number']}")
                    
                    self.log_success("Bill Creation", f"- {customer['name']}: Bill #{bill['bill_number']}")
                else:
                    self.log_error("Bill Creation", f"Status: {response.status_code}, Response: {response.text}")
                    return False

            if self.created_bills:
                self.test_results["bill_creation"] = True
                return True
            return False

        except Exception as e:
            self.log_error("Bill Creation", e)
            return False

    def test_fetch_bills(self):
        """Test fetching all bills"""
        try:
            response = self.session.get(f"{BASE_URL}/bills")
            
            if response.status_code == 200:
                bills = response.json()
                if isinstance(bills, list) and len(bills) >= len(self.created_bills):
                    self.test_results["fetch_bills"] = True
                    self.log_success("Fetch Bills", f"- Retrieved {len(bills)} bills")
                    return True
                else:
                    self.log_error("Fetch Bills", f"Expected list with at least {len(self.created_bills)} bills, got {len(bills) if isinstance(bills, list) else 'non-list'}")
            else:
                self.log_error("Fetch Bills", f"Status: {response.status_code}")
            return False

        except Exception as e:
            self.log_error("Fetch Bills", e)
            return False

    def test_search_bills(self):
        """Test bill search functionality"""
        try:
            if not self.created_bills:
                self.log_error("Search Bills", "No bills created to search")
                return False

            # Test search by bill number
            test_bill = self.created_bills[0]
            bill_number = test_bill["bill_number"]
            
            response = self.session.get(f"{BASE_URL}/bills?search={bill_number}")
            if response.status_code == 200:
                bills = response.json()
                if isinstance(bills, list) and len(bills) > 0:
                    found_bill = next((b for b in bills if b["bill_number"] == bill_number), None)
                    if found_bill:
                        self.log_success("Search Bills by Number", f"- Found bill #{bill_number}")
                    else:
                        self.log_error("Search Bills by Number", f"Bill #{bill_number} not found in search results")
                        return False
                else:
                    self.log_error("Search Bills by Number", "No bills returned")
                    return False
            else:
                self.log_error("Search Bills by Number", f"Status: {response.status_code}")
                return False

            # Test search by customer name
            customer_name = test_bill["customer_name"]
            response = self.session.get(f"{BASE_URL}/bills?search={customer_name}")
            if response.status_code == 200:
                bills = response.json()
                if isinstance(bills, list) and len(bills) > 0:
                    found_bill = next((b for b in bills if b["customer_name"] == customer_name), None)
                    if found_bill:
                        self.test_results["search_bills"] = True
                        self.log_success("Search Bills by Customer", f"- Found bills for {customer_name}")
                        return True
                    else:
                        self.log_error("Search Bills by Customer", f"Bills for {customer_name} not found")
                else:
                    self.log_error("Search Bills by Customer", "No bills returned")
            else:
                self.log_error("Search Bills by Customer", f"Status: {response.status_code}")
            
            return False

        except Exception as e:
            self.log_error("Search Bills", e)
            return False

    def test_customer_management(self):
        """Test customer management endpoints"""
        try:
            # Test get all customers
            response = self.session.get(f"{BASE_URL}/customers")
            
            if response.status_code == 200:
                customers = response.json()
                if isinstance(customers, list) and len(customers) >= len(CUSTOMERS):
                    self.log_success("Get Customers", f"- Retrieved {len(customers)} customers")
                    
                    # Test customer search
                    test_customer = customers[0]["name"]
                    response = self.session.get(f"{BASE_URL}/customers?search={test_customer}")
                    if response.status_code == 200:
                        search_results = response.json()
                        if isinstance(search_results, list) and len(search_results) > 0:
                            self.test_results["customer_management"] = True
                            self.log_success("Customer Search", f"- Found {len(search_results)} customers")
                            return True
                        else:
                            self.log_error("Customer Search", "No customers found in search")
                    else:
                        self.log_error("Customer Search", f"Status: {response.status_code}")
                else:
                    self.log_error("Get Customers", f"Expected at least {len(CUSTOMERS)} customers, got {len(customers) if isinstance(customers, list) else 'non-list'}")
            else:
                self.log_error("Get Customers", f"Status: {response.status_code}")
            
            return False

        except Exception as e:
            self.log_error("Customer Management", e)
            return False

    def test_customer_bills(self):
        """Test getting bills for a specific customer"""
        try:
            if not self.created_bills:
                self.log_error("Customer Bills", "No bills created to test")
                return False

            test_customer = self.created_bills[0]["customer_name"]
            response = self.session.get(f"{BASE_URL}/customers/{test_customer}/bills")
            
            if response.status_code == 200:
                customer_bills = response.json()
                if isinstance(customer_bills, list) and len(customer_bills) > 0:
                    # Verify bills belong to the customer
                    all_match = all(bill["customer_name"] == test_customer for bill in customer_bills)
                    if all_match:
                        self.test_results["customer_bills"] = True
                        self.log_success("Customer Bills", f"- Found {len(customer_bills)} bills for {test_customer}")
                        return True
                    else:
                        self.log_error("Customer Bills", "Some bills don't belong to the requested customer")
                else:
                    self.log_error("Customer Bills", f"Expected bills for {test_customer}, got empty list")
            else:
                self.log_error("Customer Bills", f"Status: {response.status_code}")
            
            return False

        except Exception as e:
            self.log_error("Customer Bills", e)
            return False

    def test_csv_export(self):
        """Test CSV export functionality"""
        try:
            response = self.session.get(f"{BASE_URL}/export/csv")
            
            if response.status_code == 200:
                # Check content type
                content_type = response.headers.get('content-type', '')
                if 'text/csv' in content_type:
                    # Check content disposition for filename
                    content_disposition = response.headers.get('content-disposition', '')
                    if 'bills_export.csv' in content_disposition:
                        # Check if content is not empty
                        content = response.content
                        if len(content) > 0:
                            # Basic CSV validation - check for headers
                            content_str = content.decode('utf-8')
                            if 'Bill Number' in content_str and 'Customer Name' in content_str:
                                self.test_results["csv_export"] = True
                                self.log_success("CSV Export", f"- Generated {len(content)} bytes")
                                return True
                            else:
                                self.log_error("CSV Export", "CSV content missing expected headers")
                        else:
                            self.log_error("CSV Export", "Empty CSV content")
                    else:
                        self.log_error("CSV Export", f"Incorrect filename in headers: {content_disposition}")
                else:
                    self.log_error("CSV Export", f"Incorrect content type: {content_type}")
            else:
                self.log_error("CSV Export", f"Status: {response.status_code}, Response: {response.text}")
            
            return False

        except Exception as e:
            self.log_error("CSV Export", e)
            return False

    def test_excel_export(self):
        """Test Excel export functionality"""
        try:
            response = self.session.get(f"{BASE_URL}/export/excel")
            
            if response.status_code == 200:
                # Check content type
                content_type = response.headers.get('content-type', '')
                expected_type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                if expected_type in content_type:
                    # Check content disposition for filename
                    content_disposition = response.headers.get('content-disposition', '')
                    if 'bills_export.xlsx' in content_disposition:
                        # Check if content is not empty
                        content = response.content
                        if len(content) > 0:
                            # Basic Excel validation - check for Excel file signature
                            if content.startswith(b'PK'):  # Excel files are ZIP-based
                                self.test_results["excel_export"] = True
                                self.log_success("Excel Export", f"- Generated {len(content)} bytes")
                                return True
                            else:
                                self.log_error("Excel Export", "Content doesn't appear to be a valid Excel file")
                        else:
                            self.log_error("Excel Export", "Empty Excel content")
                    else:
                        self.log_error("Excel Export", f"Incorrect filename in headers: {content_disposition}")
                else:
                    self.log_error("Excel Export", f"Incorrect content type: {content_type}")
            else:
                self.log_error("Excel Export", f"Status: {response.status_code}, Response: {response.text}")
            
            return False

        except Exception as e:
            self.log_error("Excel Export", e)
            return False

    def run_all_tests(self):
        """Run all tests in sequence"""
        print("🧪 Starting Comprehensive Backend Testing for Baba Flower Mart Billing App")
        print("=" * 80)
        
        # Test API health first
        if not self.test_api_health():
            print("❌ API is not accessible. Stopping tests.")
            return False

        # Test bill creation and auto-increment
        self.test_bill_creation_and_auto_increment()
        
        # Test bill fetching and search
        self.test_fetch_bills()
        self.test_search_bills()
        
        # Test customer management
        self.test_customer_management()
        self.test_customer_bills()
        
        # Test export functionality
        self.test_csv_export()
        self.test_excel_export()
        
        # Print summary
        self.print_summary()
        
        return all(self.test_results.values())

    def print_summary(self):
        """Print test summary"""
        print("\n" + "=" * 80)
        print("📊 TEST SUMMARY")
        print("=" * 80)
        
        passed = sum(1 for result in self.test_results.values() if result)
        total = len(self.test_results)
        
        for test_name, result in self.test_results.items():
            status = "✅ PASS" if result else "❌ FAIL"
            print(f"{status} {test_name.replace('_', ' ').title()}")
        
        print(f"\nOverall: {passed}/{total} tests passed")
        
        if self.errors:
            print(f"\n🚨 ERRORS ENCOUNTERED ({len(self.errors)}):")
            for error in self.errors:
                print(f"  • {error}")
        
        if passed == total:
            print("\n🎉 All tests passed! Backend is working correctly.")
        else:
            print(f"\n⚠️  {total - passed} test(s) failed. Please check the errors above.")

if __name__ == "__main__":
    tester = BillingAPITester()
    success = tester.run_all_tests()
    exit(0 if success else 1)