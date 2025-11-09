import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { useRouter } from 'expo-router';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface Item {
  name: string;
  quantity: string;
  rate: string;
  amount: number;
}

export default function NewBillScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [billNumber, setBillNumber] = useState('0001');
  const [date, setDate] = useState(format(new Date(), 'dd-MMM-yyyy'));
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [items, setItems] = useState<Item[]>([
    { name: '', quantity: '', rate: '', amount: 0 },
  ]);
  const [basket, setBasket] = useState('0');
  const [luggage, setLuggage] = useState('0');
  const [oldBalance, setOldBalance] = useState('0');
  const [paidAmount, setPaidAmount] = useState('0');

  useEffect(() => {
    fetchNextBillNumber();
  }, []);

  const fetchNextBillNumber = async () => {
    try {
      const response = await fetch(`${API_URL}/api/bills/next-number`);
      const data = await response.json();
      setBillNumber(data.bill_number);
    } catch (error) {
      console.error('Error fetching bill number:', error);
    }
  };

  const calculateItemAmount = (quantity: string, rate: string): number => {
    const qty = parseFloat(quantity) || 0;
    const rte = parseFloat(rate) || 0;
    return qty * rte;
  };

  const updateItem = (index: number, field: keyof Item, value: string) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    
    if (field === 'quantity' || field === 'rate') {
      newItems[index].amount = calculateItemAmount(
        newItems[index].quantity,
        newItems[index].rate
      );
    }
    
    setItems(newItems);
  };

  const addItem = () => {
    setItems([...items, { name: '', quantity: '', rate: '', amount: 0 }]);
  };

  const removeItem = (index: number) => {
    if (items.length > 1) {
      setItems(items.filter((_, i) => i !== index));
    }
  };

  const calculateTotals = () => {
    const subTotal = items.reduce((sum, item) => sum + item.amount, 0);
    const total = subTotal + parseFloat(basket || '0') + parseFloat(luggage || '0');
    const balanceDue = total + parseFloat(oldBalance || '0') - parseFloat(paidAmount || '0');
    
    return { subTotal, total, balanceDue };
  };

  const { subTotal, total, balanceDue } = calculateTotals();

  const handleSaveBill = async () => {
    if (!customerName.trim()) {
      Alert.alert('Error', 'Please enter customer name');
      return;
    }

    const hasValidItem = items.some(item => item.name.trim() !== '');
    if (!hasValidItem) {
      Alert.alert('Error', 'Please add at least one item');
      return;
    }

    setLoading(true);
    try {
      const billData = {
        date: date,
        customer_name: customerName,
        customer_phone: customerPhone,
        items: items
          .filter(item => item.name.trim() !== '')
          .map(item => ({
            name: item.name,
            quantity: parseFloat(item.quantity) || 0,
            rate: parseFloat(item.rate) || 0,
            amount: item.amount,
          })),
        basket: parseFloat(basket || '0'),
        luggage: parseFloat(luggage || '0'),
        sub_total: subTotal,
        total: total,
        old_balance: parseFloat(oldBalance || '0'),
        paid_amount: parseFloat(paidAmount || '0'),
        balance_due: balanceDue,
      };

      const response = await fetch(`${API_URL}/api/bills`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(billData),
      });

      if (!response.ok) {
        throw new Error('Failed to save bill');
      }

      const savedBill = await response.json();
      Alert.alert('Success', 'Bill saved successfully!', [
        {
          text: 'View Bill',
          onPress: () => router.push(`/bill-preview?id=${savedBill._id}`),
        },
        {
          text: 'New Bill',
          onPress: () => handleNewBill(),
        },
      ]);
    } catch (error) {
      console.error('Error saving bill:', error);
      Alert.alert('Error', 'Failed to save bill. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleNewBill = () => {
    setCustomerName('');
    setCustomerPhone('');
    setItems([{ name: '', quantity: '', rate: '', amount: 0 }]);
    setBasket('0');
    setLuggage('0');
    setOldBalance('0');
    setPaidAmount('0');
    setDate(format(new Date(), 'dd-MMM-yyyy'));
    fetchNextBillNumber();
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.row}>
            <View style={styles.halfWidth}>
              <Text style={styles.label}>S No</Text>
              <TextInput
                style={[styles.input, styles.disabled]}
                value={billNumber}
                editable={false}
              />
            </View>
            <View style={styles.halfWidth}>
              <Text style={styles.label}>Date</Text>
              <TextInput
                style={styles.input}
                value={date}
                onChangeText={setDate}
              />
            </View>
          </View>

          <View style={styles.fullWidth}>
            <Text style={styles.label}>Customer Name</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter customer name"
              value={customerName}
              onChangeText={setCustomerName}
            />
          </View>
        </View>

        <View style={styles.itemsSection}>
          <View style={styles.itemsHeader}>
            <Text style={[styles.itemHeaderText, { flex: 2 }]}>Items</Text>
            <Text style={[styles.itemHeaderText, { flex: 1 }]}>Qty</Text>
            <Text style={[styles.itemHeaderText, { flex: 1 }]}>Rate</Text>
            <Text style={[styles.itemHeaderText, { flex: 1 }]}>Amount</Text>
          </View>

          {items.map((item, index) => (
            <View key={index} style={styles.itemRow}>
              <TextInput
                style={[styles.itemInput, { flex: 2 }]}
                placeholder="Item name"
                value={item.name}
                onChangeText={(value) => updateItem(index, 'name', value)}
              />
              <TextInput
                style={[styles.itemInput, { flex: 1 }]}
                placeholder="0"
                value={item.quantity}
                onChangeText={(value) => updateItem(index, 'quantity', value)}
                keyboardType="numeric"
              />
              <TextInput
                style={[styles.itemInput, { flex: 1 }]}
                placeholder="0"
                value={item.rate}
                onChangeText={(value) => updateItem(index, 'rate', value)}
                keyboardType="numeric"
              />
              <View style={[styles.amountContainer, { flex: 1 }]}>
                <Text style={styles.amountText}>{item.amount.toFixed(2)}</Text>
                {items.length > 1 && (
                  <TouchableOpacity onPress={() => removeItem(index)}>
                    <Ionicons name="close-circle" size={20} color="#FF3B30" />
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))}

          <TouchableOpacity style={styles.addButton} onPress={addItem}>
            <Ionicons name="add-circle" size={24} color="#FFFFFF" />
            <Text style={styles.addButtonText}>Add Item</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.totalsSection}>
          <View style={styles.row}>
            <View style={styles.halfWidth}>
              <Text style={styles.label}>Basket</Text>
              <TextInput
                style={styles.input}
                placeholder="0"
                value={basket}
                onChangeText={setBasket}
                keyboardType="numeric"
              />
            </View>
            <View style={styles.halfWidth}>
              <Text style={styles.label}>Sub Total</Text>
              <TextInput
                style={[styles.input, styles.disabled]}
                value={subTotal.toFixed(2)}
                editable={false}
              />
            </View>
          </View>

          <View style={styles.row}>
            <View style={styles.halfWidth}>
              <Text style={styles.label}>Luggage</Text>
              <TextInput
                style={styles.input}
                placeholder="0"
                value={luggage}
                onChangeText={setLuggage}
                keyboardType="numeric"
              />
            </View>
            <View style={styles.halfWidth}>
              <Text style={styles.label}>Total</Text>
              <TextInput
                style={[styles.input, styles.disabled]}
                value={total.toFixed(2)}
                editable={false}
              />
            </View>
          </View>

          <View style={styles.row}>
            <View style={styles.halfWidth}>
              <Text style={styles.label}>Old Balance</Text>
              <TextInput
                style={styles.input}
                placeholder="0"
                value={oldBalance}
                onChangeText={setOldBalance}
                keyboardType="numeric"
              />
            </View>
            <View style={styles.halfWidth}>
              <Text style={styles.label}>Paid Amount</Text>
              <TextInput
                style={styles.input}
                placeholder="0"
                value={paidAmount}
                onChangeText={setPaidAmount}
                keyboardType="numeric"
              />
            </View>
          </View>

          <View style={styles.balanceDueContainer}>
            <Text style={styles.balanceDueLabel}>Balance Due:</Text>
            <Text style={styles.balanceDueValue}>{balanceDue.toFixed(2)}</Text>
          </View>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionButton, styles.newButton]}
            onPress={handleNewBill}
          >
            <Text style={styles.actionButtonText}>New Bill</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[styles.actionButton, styles.saveButton]}
            onPress={handleSaveBill}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.actionButtonText}>Save Bill</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  header: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  halfWidth: {
    flex: 1,
  },
  fullWidth: {
    marginBottom: 12,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000000',
    marginBottom: 4,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D1D6',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  disabled: {
    backgroundColor: '#F2F2F7',
    color: '#8E8E93',
  },
  itemsSection: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    marginBottom: 8,
  },
  itemsHeader: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
    paddingBottom: 8,
    borderBottomWidth: 2,
    borderBottomColor: '#007AFF',
  },
  itemHeaderText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000000',
  },
  itemRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
    alignItems: 'center',
  },
  itemInput: {
    backgroundColor: '#F2F2F7',
    borderWidth: 1,
    borderColor: '#D1D1D6',
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
  },
  amountContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F2F2F7',
    borderWidth: 1,
    borderColor: '#D1D1D6',
    borderRadius: 8,
    padding: 10,
  },
  amountText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000000',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF69B4',
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
    gap: 8,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  totalsSection: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    marginBottom: 8,
  },
  balanceDueContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#007AFF',
    padding: 16,
    borderRadius: 8,
    marginTop: 8,
  },
  balanceDueLabel: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  balanceDueValue: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  actions: {
    flexDirection: 'row',
    padding: 16,
    gap: 12,
    marginBottom: 32,
  },
  actionButton: {
    flex: 1,
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  newButton: {
    backgroundColor: '#34C759',
  },
  saveButton: {
    backgroundColor: '#007AFF',
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
