// server/banks/generic.js
exports.id = 'generic';

exports.parse = async ({ text, lines, helpers }) => {
  // วันเวลา: ไทยก่อน แล้วค่อย dd/mm/yy + เวลา
  let dt = helpers.parseThaiDateTimeLoose(text);
  if (!dt) {
    const m1 = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4}).{0,20}?(\d{1,2})[:.](\d{2})\b/);
    if (m1) {
      const [, d, m, y, hh, mm] = m1;
      dt = {
        date: `${helpers.toCEYear(y,false)}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`,
        time: `${String(hh).padStart(2,'0')}:${mm}`
      };
    }
  }

  // จำนวนเงิน: เฉพาะรูปแบบที่มีทศนิยม → กันอ่านวันที่เป็นเงิน
  const amount = helpers.findAnyAmount(lines, text);

  const senderName   = helpers.pullNameAfter(lines, /(จาก|ผู้โอน|From|Sender)/i) || null;
  const receiverName = helpers.pullNameAfter(lines, /(ไปยัง|ถึง|ผู้รับ|Recipient|To)/i) || null;

  return {
    amount: amount || 0,
    txnDate: dt?.date || null,
    txnTime: dt?.time || null,
    senderName,
    receiverName,
  };
};
