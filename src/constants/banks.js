export const BANKS = [
  { id: 'kbank', name: 'กสิกรไทย', icon: require('../../assets/icons/banks/KBank.jpeg') },
  { id: 'scb',   name: 'ไทยพาณิชย์', icon: require('../../assets/icons/banks/SCBBank.png') },
  { id: 'ktb',   name: 'กรุงไทย', icon: require('../../assets/icons/banks/KTB.jpg') },
  { id: 'bbl',   name: 'กรุงเทพ', icon: require('../../assets/icons/banks/BBL.png') },
  { id: 'bay',   name: 'กรุงศรีอยุธยา', icon: require('../../assets/icons/banks/BAY.jpeg') },
  { id: 'gsb',   name: 'ออมสิน', icon: require('../../assets/icons/banks/GSB-logo.jpg') },
  { id: 'ttb',   name: 'ทหารไทยธนชาต', icon: require('../../assets/icons/banks/TTB.png') },
  { id: 'ghb',   name: 'อาคารสงเคราะห์', icon: require('../../assets/icons/banks/GHB.png') },

];

export const BANK_ICONS = Object.fromEntries(BANKS.map(b => [b.id, b.icon]));