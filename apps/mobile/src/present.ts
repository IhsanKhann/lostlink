/**
 * Presentation of templates (prototype v2 TPL): icons, tints and labels ONLY, keyed by template key / action key.
 * What a template does (timers, radius, actions, priorities) is data in :core Templates.kt, read through the plugin.
 */
import { ICON_FOR, icon } from './ui/icons.ts';

type Tri = { en: string; ro: string; ur: string };

export interface TemplateLook { ic: string; tint: string; name: Tri; who: Tri; journey: [Tri, Tri][] }
export interface ActionLook { ic: string; label: Tri; sub: Tri }

const tri = (en: string, ro: string, ur: string): Tri => ({ en, ro, ur });

export const TEMPLATE_LOOK: Record<string, TemplateLook> = {
  trip: { ic: icon(ICON_FOR['trip']!), tint: 'buy', name: tri('Trip / Tour', 'Trip / Sair', 'سیر / ٹور'),
    who: tri('Tour groups, trekking, family trips to the north', 'Tour groups, trekking, shimal ke family trips', 'ٹور گروپ، ٹریکنگ، شمال کے فیملی ٹرپ'),
    journey: [
      [tri('Before', 'Pehle', 'پہلے'), tri('Create group, everyone joins on the bus (QR)', 'Group banayein, sab bus mein join karein (QR)', 'گروپ بنائیں، سب بس میں شامل ہوں (QR)')],
      [tri('Travel', 'Safar', 'سفر'), tri('Headcount at each stop, “We are leaving” countdown', 'Har stop par ginti, “Hum nikal rahe” ulti ginti', 'ہر اسٹاپ پر گنتی، “ہم نکل رہے ہیں” الٹی گنتی')],
      [tri('At the spot', 'Jagah par', 'جگہ پر'), tri('Meet-up points, rest stops, stragglers alert', 'Milne ki jagah, waqfa, peeche reh jane walon ka alert', 'ملنے کی جگہ، وقفہ، پیچھے رہ جانے والوں کا الرٹ')],
      [tri('Return', 'Wapsi', 'واپسی'), tri('Final headcount, group auto-ends', 'Akhri ginti, group khud khatam', 'آخری گنتی، گروپ خود ختم')]] },
  event: { ic: icon(ICON_FOR['event']!), tint: 'khata', name: tri('Procession / Event', 'Juloos / Mela', 'جلوس / میلہ'),
    who: tri('Families at processions, urs, jalsa, melas, weddings', 'Juloos, urs, jalsa, mela, shaadi mein khandan', 'جلوس، عرس، جلسہ، میلہ، شادی میں خاندان'),
    journey: [
      [tri('Before', 'Pehle', 'پہلے'), tri('Family creates group at home (QR)', 'Ghar par group banayein (QR)', 'گھر پر گروپ بنائیں (QR)')],
      [tri('In the crowd', 'Hujoom mein', 'ہجوم میں'), tri('Stay together nudges, landmark meet points', 'Saath rehne ki yaad-dehani, nishani par milna', 'ساتھ رہنے کی یاد دہانی، نشانی پر ملنا')],
      [tri('Separated', 'Bichar gaye', 'بچھڑ گئے'), tri('Auto alert + last known + arrow', 'Khud alert + akhri jagah + teer', 'خود الرٹ + آخری جگہ + تیر')],
      [tri('Going home', 'Ghar wapsi', 'گھر واپسی'), tri('“Going home” + final headcount', '“Ghar chalein” + akhri ginti', '“گھر چلیں” + آخری گنتی')]] },
  school: { ic: icon(ICON_FOR['school']!), tint: 'galla', name: tri('School trip', 'School trip', 'اسکول ٹرپ'),
    who: tri('Teachers with 20–40 students on a visit', '20–40 bachon ke saath ustaad', '۲۰–۴۰ طلبہ کے ساتھ اساتذہ'),
    journey: [
      [tri('Morning', 'Subah', 'صبح'), tri('Teacher creates group, students join by code', 'Ustaad group banaye, bache code se join', 'استاد گروپ بنائے، طلبہ کوڈ سے شامل')],
      [tri('Moving', 'Chalte hue', 'چلتے ہوئے'), tri('Line up + roll call before every move', 'Har harkat se pehle line + haazri', 'ہر حرکت سے پہلے لائن + حاضری')],
      [tri('Free time', 'Fursat', 'فرصت'), tri('Buddy check, radius alert', 'Saathi check, daire ka alert', 'ساتھی چیک، دائرے کا الرٹ')],
      [tri('Departure', 'Rawangi', 'روانگی'), tri('Roll call must be full before the bus leaves', 'Bus jane se pehle poori haazri', 'بس جانے سے پہلے پوری حاضری')]] },
  rescue: { ic: icon(ICON_FOR['rescue']!), tint: 'exp', name: tri('Emergency / Rescue', 'Emergency / Bachao', 'ایمرجنسی / بچاؤ'),
    who: tri('Flood volunteers, rescue teams, families during disasters', 'Selaab razakaar, rescue teams, aafat mein khandan', 'سیلاب رضاکار، ریسکیو ٹیمیں، آفت میں خاندان'),
    journey: [
      [tri('Disaster starts', 'Aafat shuru', 'آفت شروع'), tri('Team or family group, everyone shares battery %', 'Team ya family group, sab ki battery nazar', 'ٹیم یا فیملی گروپ، سب کی بیٹری نظر')],
      [tri('Search', 'Talaash', 'تلاش'), tri('Hazard pins, “I am safe” check-ins', 'Khatre ke nishan, “Main mehfooz” check-in', 'خطرے کے نشان، “میں محفوظ” چیک ان')],
      [tri('Help needed', 'Madad chahiye', 'مدد چاہیے'), tri('SOS / medical / trapped — relayed first by every phone', 'MADAD / doctor / phanse — har phone pehle pohnchaye', 'مدد / طبی / پھنسے — ہر فون پہلے پہنچائے')],
      [tri('Evacuate', 'Nikalna', 'انخلا'), tri('Evacuation point + headcount', 'Nikalne ki jagah + ginti', 'انخلا کی جگہ + گنتی')]] },
  convoy: { ic: icon(ICON_FOR['convoy']!), tint: 'loan', name: tri('Convoy / Vehicles', 'Gaariyon ka qafila', 'گاڑیوں کا قافلہ'),
    who: tri('Families driving in several cars, bus + van, baraat', 'Kai gaariyon mein khandan, bus + van, baraat', 'کئی گاڑیوں میں خاندان، بس + وین، بارات'),
    journey: [
      [tri('Start', 'Shuru', 'شروع'), tri('One phone per vehicle joins', 'Har gaari se aik phone join', 'ہر گاڑی سے ایک فون شامل')],
      [tri('On the road', 'Raaste mein', 'راستے میں'), tri('“Stop ahead”, fuel, slow down', '“Aage ruk rahe”, petrol, aahista', '“آگے رک رہے”، پیٹرول، آہستہ')],
      [tri('Problem', 'Masla', 'مسئلہ'), tri('Breakdown pin, others wait', 'Kharabi ka nishan, baqi intezar', 'خرابی کا نشان، باقی انتظار')],
      [tri('Arrive', 'Pohnchna', 'پہنچنا'), tri('All vehicles arrived', 'Sab gaariyan pohnch gayin', 'سب گاڑیاں پہنچ گئیں')]] },
};

const act = (ic: string, label: Tri, sub: Tri): ActionLook => ({ ic, label, sub });

/** Keyed by template key + action key (the school "headcount" is "Roll call"), falling back to the action key alone. */
export const ACTION_LOOK: Record<string, ActionLook> = {
  leaving: act(icon(ICON_FOR['leaving']!), tri('We are leaving', 'Hum nikal rahe hain', 'ہم نکل رہے ہیں'), tri('Leaving in N min — come back', 'N min mein nikal rahe — wapas aayein', 'N منٹ میں نکل رہے — واپس آئیں')),
  'school.leaving': act(icon(ICON_FOR['school.leaving']!), tri('Bus departing', 'Bus ja rahi', 'بس جا رہی ہے'), tri('Back in N min', 'N min mein wapas', 'N منٹ میں واپس')),
  meetup: act(icon(ICON_FOR['meetup']!), tri('Meet up here', 'Yahan milein', 'یہاں ملیں'), tri('Pins my spot', 'Meri jagah ka nishan', 'میری جگہ کا نشان')),
  gather: act(icon(ICON_FOR['gather']!), tri('Gather at bus', 'Bus pe jama hon', 'بس پر جمع ہوں'), tri('Everyone to the vehicle', 'Sab gaari ki taraf', 'سب گاڑی کی طرف')),
  headcount: act(icon(ICON_FOR['headcount']!), tri('Headcount', 'Ginti', 'گنتی'), tri('Everyone taps “I am here”', 'Sab “Main haazir” dabayein', 'سب “میں موجود” دبائیں')),
  'school.headcount': act(icon(ICON_FOR['school.headcount']!), tri('Roll call', 'Haazri', 'حاضری'), tri('Each student taps “Present”', 'Har bacha “Haazir” dabaye', 'ہر طالب علم “حاضر” دبائے')),
  rest: act(icon(ICON_FOR['rest']!), tri('Rest stop', 'Waqfa', 'وقفہ'), tri('Free time for N min, stay near', 'N min fursat, qareeb rahein', 'N منٹ فرصت، قریب رہیں')),
  wait: act(icon(ICON_FOR['wait']!), tri('Wait for me', 'Mera intezar karein', 'میرا انتظار کریں'), tri('I am coming', 'Main aa raha hoon', 'میں آ رہا ہوں')),
  late: act(icon(ICON_FOR['late']!), tri('Running late', 'Der ho rahi hai', 'دیر ہو رہی ہے'), tri('With my location', 'Meri jagah ke saath', 'میری جگہ کے ساتھ')),
  sos: act(icon(ICON_FOR['sos']!), tri('SOS', 'Madad', 'مدد'), tri('Hold 2 s', '2 s dabayein', '۲ سیکنڈ دبائیں')),
  together: act(icon(ICON_FOR['together']!), tri('Stay together', 'Saath rahein', 'ساتھ رہیں'), tri('Crowd getting heavy', 'Hujoom barh raha', 'ہجوم بڑھ رہا')),
  landmark: act(icon(ICON_FOR['landmark']!), tri('Meet at my spot', 'Meri jagah milein', 'میری جگہ ملیں'), tri('Pins my spot for everyone', 'Sab ke liye meri jagah ka nishan', 'سب کے لیے میری جگہ کا نشان')),
  child: act(icon(ICON_FOR['child']!), tri('Child missing', 'Bacha gum', 'بچہ گم'), tri('Urgent — everyone looks', 'Fori — sab dhoondein', 'فوری — سب ڈھونڈیں')),
  safe: act(icon(ICON_FOR['safe']!), tri('I am safe', 'Main theek hoon', 'میں ٹھیک ہوں'), tri('One tap reassurance', 'Aik tap tasalli', 'ایک ٹیپ تسلی')),
  water: act(icon(ICON_FOR['water']!), tri('Water / sabeel here', 'Paani yahan', 'پانی یہاں'), tri('Pin it for others', 'Doosron ke liye nishan', 'دوسروں کے لیے نشان')),
  home: act(icon(ICON_FOR['home']!), tri('Going home', 'Ghar chalein', 'گھر چلیں'), tri('Leave in N min', 'N min mein chalein', 'N منٹ میں چلیں')),
  lineup: act(icon(ICON_FOR['lineup']!), tri('Line up here', 'Yahan line banayein', 'یہاں لائن بنائیں'), tri('Students come to the teacher', 'Bache ustaad ke paas', 'طلبہ استاد کے پاس')),
  buddy: act(icon(ICON_FOR['buddy']!), tri('Buddy check', 'Saathi check', 'ساتھی چیک'), tri('Is your buddy with you?', 'Saathi saath hai?', 'ساتھی ساتھ ہے؟')),
  teacher: act(icon(ICON_FOR['teacher']!), tri('Teacher is here', 'Ustaad yahan', 'استاد یہاں'), tri('Pins teacher location', 'Ustaad ki jagah ka nishan', 'استاد کی جگہ کا نشان')),
  medical: act(icon(ICON_FOR['medical']!), tri('Need medical', 'Doctor chahiye', 'طبی مدد چاہیے'), tri('How many people', 'Kitne log', 'کتنے لوگ')),
  trapped: act(icon(ICON_FOR['trapped']!), tri('Trapped', 'Phans gaye', 'پھنس گئے'), tri('How many people', 'Kitne log', 'کتنے لوگ')),
  hazard: act(icon(ICON_FOR['hazard']!), tri('Danger here — avoid', 'Khatra — idhar na aayein', 'خطرہ — ادھر نہ آئیں'), tri('Pins the danger', 'Khatre ka nishan', 'خطرے کا نشان')),
  evac: act(icon(ICON_FOR['evac']!), tri('Evacuate to here', 'Yahan aa jayein', 'یہاں آ جائیں'), tri('Safe point', 'Mehfooz jagah', 'محفوظ جگہ')),
  supplies: act(icon(ICON_FOR['supplies']!), tri('Need water/food', 'Paani/khana chahiye', 'پانی/کھانا چاہیے'), tri('For how many', 'Kitne logon ke liye', 'کتنے لوگوں کے لیے')),
  coming: act(icon(ICON_FOR['coming']!), tri('Help is coming', 'Madad aa rahi', 'مدد آ رہی ہے'), tri('Tell them to hold on', 'Hosla rakhein', 'حوصلہ رکھیں')),
  stop: act(icon(ICON_FOR['stop']!), tri('Stopping ahead', 'Aagay ruk rahe', 'آگے رک رہے ہیں'), tri('Pins the stop', 'Rukne ka nishan', 'رکنے کا نشان')),
  fuel: act(icon(ICON_FOR['fuel']!), tri('Fuel stop', 'Petrol ke liye', 'پیٹرول کے لیے'), tri('Pins the pump', 'Pump ka nishan', 'پمپ کا نشان')),
  slow: act(icon(ICON_FOR['slow']!), tri('Slow down', 'Aahista chalein', 'آہستہ چلیں'), tri('Someone fell behind', 'Koi peeche reh gaya', 'کوئی پیچھے رہ گیا')),
  breakdown: act(icon(ICON_FOR['breakdown']!), tri('Breakdown', 'Gaari kharab', 'گاڑی خراب'), tri('Pin + wait', 'Nishan + intezar', 'نشان + انتظار')),
  waiting: act(icon(ICON_FOR['waiting']!), tri('Waiting here', 'Yahan intezar', 'یہاں انتظار'), tri('Pins my spot', 'Meri jagah ka nishan', 'میری جگہ کا نشان')),
};

export function actionLook(tplKey: string, actionKey: string): ActionLook {
  return ACTION_LOOK[`${tplKey}.${actionKey}`] ?? ACTION_LOOK[actionKey] ?? act(icon('dots'), tri(actionKey, actionKey, actionKey), tri('', '', ''));
}

/** Member tints rotate through the POS module tints by index — identity only, never meaning. */
const TINTS = ['sell', 'khata', 'galla', 'stock', 'buy', 'exp', 'loan', 'rep'];
export const tintOf = (idx: number): string => TINTS[idx % TINTS.length]!;
export const tintCss = (tn: string): string => `color:var(--m-${tn});background:var(--m-${tn}-bg)`;
