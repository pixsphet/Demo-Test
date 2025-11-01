export const EXPENSE_CATEGORIES =[
    { id: 'food',        name_th: 'อาหาร/เครื่องดื่ม', icon: require('../../assets/icons/categories/food.png') },
    { id: 'beauty',      name_th: 'เสริมสวย', icon: require('../../assets/icons/categories/เสริมสวย.png') },
    { id: 'transport',   name_th: 'เดินทาง', icon: require('../../assets/icons/categories/เดินทาง.png') },
    { id: 'health',      name_th: 'สุขภาพ', icon: require('../../assets/icons/categories/สุขภาพ.png') },
    { id: 'shopping',    name_th: 'ช้อปปิ้ง',             icon: require('../../assets/icons/categories/ช้อปปิ้ง.png') },
    { id: 'housing',     name_th: 'ที่อยู่อาศัย',         icon: require('../../assets/icons/categories/ที่อยู่.png') },
    { id: 'internet',    name_th: 'โทรศัพท์/อินเตอร์เน็ต', icon: require('../../assets/icons/categories/internet.png') },
];

export const INCOME_CATEGORIES = [
  { id: 'salary',      name_th: 'เงินเดือน',     icon: require('../../assets/icons/categories/เงินเดือน.png') },
  { id: 'side',        name_th: 'รายได้เสริม',   icon: require('../../assets/icons/categories/รายได้เสริม.png') },
  { id: 'bonus',       name_th: 'เงินปันผล',     icon: require('../../assets/icons/categories/โบนัส.png') },
  { id: 'gift',        name_th: 'ของขวัญ',       icon: require('../../assets/icons/categories/ของขวัญ.png') },
];

export const CATEGORY_BY_ID = Object.fromEntries(
  [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].map(c => [c.id, c])
);

//*รายจ่าย* อาหาร/เครื่องดื่ม  เสริมสวย  เดินทาง  สุขภาพ  ช้อปปิ้ง  ที่อยู่อาศัย  โทรศัพท์/อินเตอร์เน็ต  อื่น
//*รายรับ*  เงินเดือน  รายได้เสริม  เงินปันผล  ของขวัญ อื่นๆ