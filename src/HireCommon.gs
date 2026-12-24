/**
 * HireCommon.gs – small helpers shared by the hire, People and CRUX Policy code: addresses, e-mail checks, the place of work,
 * the Company's legal name and the jurisdiction clause of the exit undertaking. Kept from the HR-tool joining kit, which was
 * removed on 25-Dec-2026 when new joiners moved to CRUX Policy packs.
 */
var KIT_EMAIL_TYPOS_ = /@(gmal|gmial|gamil|gnail|gmai|gmail\.co|gmaill|yaho|yahooo|hotmial|hotmal|outlok|rediffmial)\.(com|in|co\.in)?$|@gmail\.co$/i;
var PIN_STATE_ = { '11': 'Delhi', '12': 'Haryana', '13': 'Haryana', '14': 'Punjab', '15': 'Punjab', '16': 'Chandigarh', '17': 'Himachal Pradesh', '18': 'Jammu and Kashmir', '19': 'Jammu and Kashmir',
  '20': 'Uttar Pradesh', '21': 'Uttar Pradesh', '22': 'Uttar Pradesh', '23': 'Uttar Pradesh', '24': 'Uttarakhand', '25': 'Uttar Pradesh', '26': 'Uttarakhand', '27': 'Uttar Pradesh', '28': 'Uttar Pradesh',
  '30': 'Rajasthan', '31': 'Rajasthan', '32': 'Rajasthan', '33': 'Rajasthan', '34': 'Rajasthan', '36': 'Gujarat', '37': 'Gujarat', '38': 'Gujarat', '39': 'Gujarat', '40': 'Maharashtra', '41': 'Maharashtra',
  '42': 'Maharashtra', '43': 'Maharashtra', '44': 'Maharashtra', '45': 'Madhya Pradesh', '46': 'Madhya Pradesh', '47': 'Madhya Pradesh', '48': 'Madhya Pradesh', '49': 'Chhattisgarh', '50': 'Telangana',
  '51': 'Andhra Pradesh', '52': 'Andhra Pradesh', '53': 'Andhra Pradesh', '56': 'Karnataka', '57': 'Karnataka', '58': 'Karnataka', '59': 'Karnataka', '60': 'Tamil Nadu', '61': 'Tamil Nadu', '62': 'Tamil Nadu',
  '63': 'Tamil Nadu', '64': 'Tamil Nadu', '67': 'Kerala', '68': 'Kerala', '69': 'Kerala', '70': 'West Bengal', '71': 'West Bengal', '72': 'West Bengal', '73': 'West Bengal', '74': 'West Bengal',
  '75': 'Odisha', '76': 'Odisha', '77': 'Odisha', '78': 'Assam', '79': 'North Eastern States', '80': 'Bihar', '81': 'Bihar', '82': 'Jharkhand', '83': 'Jharkhand', '84': 'Bihar', '85': 'Bihar' };
var STATE_NAMES_ = ['Andhra Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Odisha', 'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];

/* ---------------- helpers ---------------- */
function properCase_(s) { return String(s || '').toLowerCase().replace(/(^|[\s,.(/-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Chs|Ltd|Co|Bk|Po|Ps|Rd|No)\b/g, w => ({ Chs: 'CHS', Ltd: 'Ltd', Co: 'Co', Bk: 'BK', Po: 'PO', Ps: 'PS', Rd: 'Rd', No: 'No' }[w])); }
/** Cleaned address: commas, proper case kept as typed when already mixed case, State spelled out (from the PIN code when missing), PIN at the end. */
function kitAddress_(a) {
  let s = String(a || '').replace(/\s+/g, ' ').trim(); if (!s) return '';
  if (s === s.toUpperCase() || s === s.toLowerCase()) s = properCase_(s);
  const pin = (s.match(/\b(\d{3})\s?(\d{3})\b(?!.*\b\d{6}\b)/) || []);
  s = s.replace(/\s*[-–,]?\s*\b\d{3}\s?\d{3}\b\.?\s*$/, '').replace(/\s*,\s*/g, ', ').replace(/,\s*$/, '').trim();
  s = s.replace(/\s*-\s*$/, '').replace(/([A-Za-z])-(?=\s|$)/g, '$1');
  const code = pin[1] ? pin[1] + pin[2] : '', st = STATE_NAMES_.find(n => new RegExp('\\b' + n + '\\b', 'i').test(s)) || (code ? PIN_STATE_[code.slice(0, 2)] : '');
  if (st && !new RegExp('\\b' + st + '\\b', 'i').test(s)) s += ', ' + st;
  return s + (code ? ' ' + code : '');
}
function kitEmailProblem_(e) { e = String(e || '').trim(); if (!e) return 'missing'; if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(e)) return 'not a valid e-mail address'; if (KIT_EMAIL_TYPOS_.test(e)) return 'the domain looks mistyped (' + e.split('@')[1] + ')'; return ''; }
function kitStateName_(code) { return (GOV_STATES_.find(s => s[0] === code) || [])[1] || ''; }
function kitPlaceFull_(o) {
  const loc = str_(o.location).replace(/\s*–\s*HO$/i, ''), st = kitStateName_(o.work_state);
  return st && loc.toLowerCase().indexOf(st.toLowerCase()) < 0 ? loc.split(',')[0].trim() + ', ' + st : loc;
}
function shortLegal_(lh) { return String(lh.legal || 'Crux Risk Management Private Limited').replace(/Private Limited/i, 'Pvt Ltd'); }
function fullLegal_(lh) { return String(lh.legal || 'Crux Risk Management Private Limited').replace(/Pvt\.?\s*Ltd\.?/i, 'Private Limited'); }
function kitJur_(subject, parties) {
  return subject + ' governed by the laws of India. The courts at Thane and/or Mumbai, Maharashtra, only, shall have exclusive jurisdiction over all disputes arising out of or in connection with ' +
    (parties ? 'it, and the Parties submit' : 'your employment, and you and the Company submit') + ' to the jurisdiction of those courts. This does not take away the jurisdiction that a labour law mandatorily gives to an authority or tribunal constituted under it.';
}
function uniq_(a) { return a.map(x => str_(x)).filter((v, i, s) => v && s.indexOf(v) === i); }
