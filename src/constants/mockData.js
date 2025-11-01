// src/data/mockData.js

export const MOCK_ACCOUNTS = [
  { id: '1', bankName: 'SCB', accountNumber: 'xxx-2980', iconColor: '#5B2C6F', balance: 12500.50 },
  { id: '2', bankName: 'KBank', accountNumber: 'xxx-1456', iconColor: '#36c75cff', balance: 5500.00 },
  { id: '3', bankName: 'Krungthai', accountNumber: 'xxx-8812', iconColor: '#1A73E8', balance: 9800.75 },
  { id: '4', bankName: 'Krungsri', accountNumber: 'xxx-9999', iconColor: '#f7f71aff', balance: 1500.00 },
];

export const MOCK_CATEGORIES = [
  { id: 'cat1', name: 'อาหารและเครื่องดื่ม', type: 'expense', color: '#FF5733' },
  { id: 'cat2', name: 'ค่าเดินทาง', type: 'expense', color: '#C70039' },
  { id: 'cat3', name: 'เงินเดือน', type: 'income', color: '#33FF57' },
  { id: 'cat4', name: 'บิล/ค่าใช้จ่าย', type: 'expense', color: '#33C7FF' },
  { id: 'cat5', name: 'ช็อปปิ้ง', type: 'expense', color: '#f7e11aff' },
  { id: 'cat6', name: 'บันเทิง', type: 'expense', color: '#800080' },
];

// MOCK_TRANSACTIONS - เพิ่มข้อมูลให้ครบทุกวันในสัปดาห์ที่ 2 (8-14 ก.ย.)
export const MOCK_TRANSACTIONS = [
  // ===== สัปดาห์ที่ 1 (1-7 ก.ย.) =====
  // SCB
  { accountId: '1', categoryId: 'cat1', amount: 120, date: '2025-09-01' },
  { accountId: '1', categoryId: 'cat3', amount: 2000, date: '2025-09-02' }, // income

  // KBank
  { accountId: '2', categoryId: 'cat2', amount: 350, date: '2025-09-03' },
  { accountId: '2', categoryId: 'cat3', amount: 1500, date: '2025-09-04' }, // income

  // Krungthai
  { accountId: '3', categoryId: 'cat1', amount: 500, date: '2025-09-02' },
  { accountId: '3', categoryId: 'cat4', amount: 800, date: '2025-09-05' },

  // Krungsri
  { accountId: '4', categoryId: 'cat2', amount: 200, date: '2025-09-01' },
  { accountId: '4', categoryId: 'cat3', amount: 1000, date: '2025-09-03' }, // income

  // ===== สัปดาห์ที่ 2 (8-14 ก.ย.) - เพิ่มข้อมูลทุกวัน =====
  
  // วันที่ 8 ก.ย. (อาทิตย์)
  { accountId: '1', categoryId: 'cat5', amount: 400, date: '2025-09-08' }, // expense
  { accountId: '1', categoryId: 'cat3', amount: 300, date: '2025-09-08' }, // income
  { accountId: '4', categoryId: 'cat5', amount: 300, date: '2025-09-08' }, // expense

  // วันที่ 9 ก.ย. (จันทร์)
  { accountId: '1', categoryId: 'cat6', amount: 150, date: '2025-09-09' }, // expense
  { accountId: '1', categoryId: 'cat3', amount: 500, date: '2025-09-09' }, // income
  { accountId: '4', categoryId: 'cat6', amount: 100, date: '2025-09-09' }, // expense
  { accountId: '4', categoryId: 'cat3', amount: 400, date: '2025-09-09' }, // income

  // วันที่ 10 ก.ย. (อังคาร)
  { accountId: '2', categoryId: 'cat5', amount: 600, date: '2025-09-10' }, // expense
  { accountId: '2', categoryId: 'cat3', amount: 700, date: '2025-09-10' }, // income
  { accountId: '1', categoryId: 'cat1', amount: 200, date: '2025-09-10' }, // expense

  // วันที่ 11 ก.ย. (พุธ)
  { accountId: '3', categoryId: 'cat6', amount: 250, date: '2025-09-11' }, // expense
  { accountId: '3', categoryId: 'cat3', amount: 600, date: '2025-09-11' }, // income
  { accountId: '2', categoryId: 'cat1', amount: 180, date: '2025-09-11' }, // expense

  // วันที่ 12 ก.ย. (พฤหัสบดี)
  { accountId: '1', categoryId: 'cat2', amount: 150, date: '2025-09-12' }, // expense
  { accountId: '1', categoryId: 'cat3', amount: 450, date: '2025-09-12' }, // income
  { accountId: '4', categoryId: 'cat4', amount: 500, date: '2025-09-12' }, // expense

  // วันที่ 13 ก.ย. (ศุกร์)
  { accountId: '2', categoryId: 'cat6', amount: 300, date: '2025-09-13' }, // expense
  { accountId: '2', categoryId: 'cat3', amount: 800, date: '2025-09-13' }, // income
  { accountId: '3', categoryId: 'cat1', amount: 220, date: '2025-09-13' }, // expense

  // วันที่ 14 ก.ย. (เสาร์)
  { accountId: '1', categoryId: 'cat5', amount: 350, date: '2025-09-14' }, // expense
  { accountId: '3', categoryId: 'cat5', amount: 450, date: '2025-09-14' }, // expense
  { accountId: '4', categoryId: 'cat3', amount: 550, date: '2025-09-14' }, // income
  { accountId: '2', categoryId: 'cat2', amount: 180, date: '2025-09-14' }, // expense

  // ===== สัปดาห์ที่ 3-4 (ข้อมูลเพิ่มเติมสำหรับรายเดือน) =====
  { accountId: '1', categoryId: 'cat1', amount: 250, date: '2025-09-15' },
  { accountId: '2', categoryId: 'cat4', amount: 1200, date: '2025-09-16' },
  { accountId: '3', categoryId: 'cat2', amount: 300, date: '2025-09-18' },
  { accountId: '4', categoryId: 'cat1', amount: 180, date: '2025-09-20' },
  { accountId: '1', categoryId: 'cat3', amount: 3000, date: '2025-09-25' }, // income
  { accountId: '2', categoryId: 'cat3', amount: 2500, date: '2025-09-25' }, // income
];