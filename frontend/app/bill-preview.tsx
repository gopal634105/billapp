import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { captureRef } from 'react-native-view-shot';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface Item {
  name: string;
  quantity: number;
  rate: number;
  amount: number;
}

interface Bill {
  _id: string;
  bill_number: string;
  date: string;
  customer_name: string;
  customer_phone: string;
  items: Item[];
  basket: number;
  luggage: number;
  sub_total: number;
  total: number;
  old_balance: number;
  paid_amount: number;
  balance_due: number;
}

export default function BillPreviewScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const billRef = useRef(null);
  const [bill, setBill] = useState<Bill | null>(null);
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (id) {
      fetchBill(id as string);
    }
  }, [id]);

  const fetchBill = async (billId: string) => {
    try {
      const response = await fetch(`${API_URL}/api/bills/${billId}`);
      const data = await response.json();
      setBill(data);
    } catch (error) {
      console.error('Error fetching bill:', error);
      Alert.alert('Error', 'Failed to load bill');
    } finally {
      setLoading(false);
    }
  };

  const handleShare = async () => {
    if (!billRef.current) return;

    setSharing(true);
    try {
      const uri = await captureRef(billRef, {
        format: 'png',
        quality: 1,
      });

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: `Bill #${bill?.bill_number}`,
        });
      } else {
        Alert.alert('Error', 'Sharing is not available on this device');
      }
    } catch (error) {
      console.error('Error sharing bill:', error);
      Alert.alert('Error', 'Failed to share bill');
    } finally {
      setSharing(false);
    }
  };

  const handlePrint = async () => {
    if (!bill) return;

    setPrinting(true);
    try {
      const html = generatePrintHTML(bill);
      await Print.printAsync({
        html,
      });
    } catch (error) {
      console.error('Error printing bill:', error);
      Alert.alert('Error', 'Failed to print bill');
    } finally {
      setPrinting(false);
    }
  };

  const generatePrintHTML = (billData: Bill) => {
    const itemsRows = billData.items
      .map(
        (item) => `
        <tr>
          <td style="border: 1px solid #000; padding: 8px;">${item.name}</td>
          <td style="border: 1px solid #000; padding: 8px; text-align: center;">${item.quantity}</td>
          <td style="border: 1px solid #000; padding: 8px; text-align: right;">${item.rate.toFixed(2)}</td>
          <td style="border: 1px solid #000; padding: 8px; text-align: right;">${item.amount.toFixed(2)}</td>
        </tr>
      `
      )
      .join('');

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Bill #${billData.bill_number}</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              margin: 20px;
            }
            .header {
              text-align: center;
              margin-bottom: 20px;
            }
            .business-name {
              color: #DC143C;
              font-size: 32px;
              font-weight: bold;
              font-style: italic;
              margin-bottom: 5px;
            }
            .business-info {
              font-size: 12px;
              color: #228B22;
              line-height: 1.4;
            }
            .bill-info {
              display: flex;
              justify-content: space-between;
              margin: 20px 0;
              padding: 10px;
              border: 1px solid #000;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin: 20px 0;
            }
            th {
              background-color: #f0f0f0;
              padding: 10px;
              border: 1px solid #000;
            }
            .totals {
              float: right;
              width: 50%;
              margin-top: 20px;
            }
            .totals table {
              width: 100%;
            }
            .totals td {
              padding: 8px;
              border: 1px solid #000;
            }
            .balance-due {
              font-weight: bold;
              background-color: #f0f0f0;
            }
            .signatures {
              display: flex;
              justify-content: space-between;
              margin-top: 60px;
              padding-top: 20px;
              border-top: 1px solid #000;
            }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="business-name">Baba Flower Mart</div>
            <div class="business-info">
              S No-4 Guddi Malkapur Hyderabad Telangana<br>
              5-2-22/A/38/36 New Osmangunj Hyderabad Telai<br>
              Phone No: 9849078633
            </div>
          </div>

          <div class="bill-info">
            <div><strong>S No:</strong> ${billData.bill_number}</div>
            <div><strong>Date:</strong> ${billData.date}</div>
          </div>

          <div><strong>To:</strong> ${billData.customer_name}</div>

          <table>
            <thead>
              <tr>
                <th>Items</th>
                <th>Qty</th>
                <th>Rate</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              ${itemsRows}
            </tbody>
          </table>

          <div class="totals">
            <table>
              <tr>
                <td>Sub Total</td>
                <td style="text-align: right;">${billData.sub_total.toFixed(2)}</td>
              </tr>
              <tr>
                <td>Luggage</td>
                <td style="text-align: right;">${billData.luggage.toFixed(2)}</td>
              </tr>
              <tr>
                <td>Total Rs</td>
                <td style="text-align: right;">${billData.total.toFixed(2)}</td>
              </tr>
              <tr>
                <td>Old Balance</td>
                <td style="text-align: right;">${billData.old_balance.toFixed(2)}</td>
              </tr>
              <tr>
                <td>Paid Amount</td>
                <td style="text-align: right;">${billData.paid_amount.toFixed(2)}</td>
              </tr>
              <tr class="balance-due">
                <td>Balance Due</td>
                <td style="text-align: right;">${billData.balance_due.toFixed(2)}</td>
              </tr>
            </table>
          </div>

          <div style="clear: both;"></div>

          <div class="signatures">
            <div>_______________________<br>Receiver Signature</div>
            <div>_______________________<br>Authorized Signature</div>
          </div>
        </body>
      </html>
    `;
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  if (!bill) {
    return (
      <View style={styles.centered}>
        <Text>Bill not found</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={styles.container}>
        <View ref={billRef} style={styles.billContainer} collapsable={false}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.businessName}>Baba Flower Mart</Text>
            <Text style={styles.businessInfo}>
              S No-4 Guddi Malkapur Hyderabad Telangana
            </Text>
            <Text style={styles.businessInfo}>
              5-2-22/A/38/36 New Osmangunj Hyderabad Telai
            </Text>
            <Text style={styles.businessInfo}>Phone No: 9849078633</Text>
          </View>

          {/* Bill Info */}
          <View style={styles.billInfo}>
            <View style={styles.billInfoRow}>
              <Text style={styles.billInfoLabel}>S No: {bill.bill_number}</Text>
              <Text style={styles.billInfoLabel}>Date: {bill.date}</Text>
            </View>
          </View>

          {/* Customer */}
          <View style={styles.customerSection}>
            <Text style={styles.customerLabel}>To: {bill.customer_name}</Text>
          </View>

          {/* Items Table */}
          <View style={styles.table}>
            <View style={styles.tableHeader}>
              <Text style={[styles.tableHeaderText, { flex: 2 }]}>Items</Text>
              <Text style={[styles.tableHeaderText, { flex: 1 }]}>Qty</Text>
              <Text style={[styles.tableHeaderText, { flex: 1 }]}>Rate</Text>
              <Text style={[styles.tableHeaderText, { flex: 1 }]}>Amount</Text>
            </View>

            {bill.items.map((item, index) => (
              <View key={index} style={styles.tableRow}>
                <Text style={[styles.tableCell, { flex: 2 }]}>{item.name}</Text>
                <Text style={[styles.tableCell, { flex: 1 }]}>{item.quantity}</Text>
                <Text style={[styles.tableCell, { flex: 1 }]}>{item.rate.toFixed(2)}</Text>
                <Text style={[styles.tableCell, { flex: 1 }]}>{item.amount.toFixed(2)}</Text>
              </View>
            ))}
          </View>

          {/* Totals */}
          <View style={styles.totalsContainer}>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Sub Total</Text>
              <Text style={styles.totalValue}>{bill.sub_total.toFixed(2)}</Text>
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Luggage</Text>
              <Text style={styles.totalValue}>{bill.luggage.toFixed(2)}</Text>
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total Rs</Text>
              <Text style={styles.totalValue}>{bill.total.toFixed(2)}</Text>
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Old Balance</Text>
              <Text style={styles.totalValue}>{bill.old_balance.toFixed(2)}</Text>
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Paid Amount</Text>
              <Text style={styles.totalValue}>{bill.paid_amount.toFixed(2)}</Text>
            </View>
            <View style={[styles.totalRow, styles.balanceDueRow]}>
              <Text style={styles.balanceDueLabel}>Balance Due</Text>
              <Text style={styles.balanceDueValue}>{bill.balance_due.toFixed(2)}</Text>
            </View>
          </View>

          {/* Signatures */}
          <View style={styles.signatures}>
            <View style={styles.signatureBox}>
              <View style={styles.signatureLine} />
              <Text style={styles.signatureLabel}>Receiver Signature</Text>
            </View>
            <View style={styles.signatureBox}>
              <View style={styles.signatureLine} />
              <Text style={styles.signatureLabel}>Authorized Signature</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Action Buttons */}
      <View style={styles.actionBar}>
        <TouchableOpacity
          style={[styles.actionButton, styles.shareButton]}
          onPress={handleShare}
          disabled={sharing}
        >
          {sharing ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="share-social" size={24} color="#FFFFFF" />
              <Text style={styles.actionButtonText}>Share</Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.printButton]}
          onPress={handlePrint}
          disabled={printing}
        >
          {printing ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="print" size={24} color="#FFFFFF" />
              <Text style={styles.actionButtonText}>Print</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  billContainer: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    padding: 20,
    borderRadius: 8,
  },
  header: {
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: '#000000',
    paddingBottom: 16,
    marginBottom: 16,
  },
  businessName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#DC143C',
    fontStyle: 'italic',
    marginBottom: 8,
  },
  businessInfo: {
    fontSize: 12,
    color: '#228B22',
    textAlign: 'center',
    lineHeight: 18,
  },
  billInfo: {
    borderWidth: 1,
    borderColor: '#000000',
    padding: 12,
    marginBottom: 16,
  },
  billInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  billInfoLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000000',
  },
  customerSection: {
    marginBottom: 16,
  },
  customerLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000000',
  },
  table: {
    borderWidth: 1,
    borderColor: '#000000',
    marginBottom: 16,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#F0F0F0',
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
    padding: 10,
  },
  tableHeaderText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000000',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
    padding: 10,
  },
  tableCell: {
    fontSize: 14,
    color: '#000000',
  },
  totalsContainer: {
    alignSelf: 'flex-end',
    width: '60%',
    borderWidth: 1,
    borderColor: '#000000',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  totalLabel: {
    fontSize: 14,
    color: '#000000',
  },
  totalValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000000',
  },
  balanceDueRow: {
    backgroundColor: '#F0F0F0',
    borderBottomWidth: 0,
  },
  balanceDueLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000000',
  },
  balanceDueValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000000',
  },
  signatures: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 40,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: '#000000',
  },
  signatureBox: {
    alignItems: 'center',
  },
  signatureLine: {
    width: 120,
    height: 1,
    backgroundColor: '#000000',
    marginBottom: 8,
  },
  signatureLabel: {
    fontSize: 12,
    color: '#000000',
  },
  actionBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    padding: 16,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: '#E5E5EA',
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 8,
    gap: 8,
  },
  shareButton: {
    backgroundColor: '#9B59B6',
  },
  printButton: {
    backgroundColor: '#FF6B35',
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
