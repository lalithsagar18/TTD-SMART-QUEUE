import { useMemo } from 'react';
import { ApiError } from './api';
import { usePrefs } from './store';
import type { Lang } from './types';
import { parseKey } from './sim';
import { CONTROL } from './words-control';
import { FRONT } from './words-front';
import { MORE } from './words-more';
import { TWIN } from './words-twin';
import { WORK } from './words-work';

/** key: [English, Telugu, Hindi] */
const S = {
  ...WORK,
  ...CONTROL,
  ...FRONT,
  ...TWIN,
  ...MORE,
  appName: ['TTD Smart Queue', 'TTD స్మార్ట్ క్యూ', 'TTD स्मार्ट कतार'],
  tagline: ['Seven hills, one calm queue', 'ఏడు కొండలు, ఒకే ప్రశాంత క్యూ', 'सात पहाड़ियाँ, एक शांत कतार'],
  notOfficial: ['Concept demo. Not an official TTD service.', 'ఇది నమూనా డెమో మాత్రమే. TTD అధికారిక సేవ కాదు.', 'यह केवल डेमो है। टीटीडी की आधिकारिक सेवा नहीं।'],
  home: ['Home', 'హోమ్', 'होम'],
  book: ['Book darshan', 'దర్శనం బుక్', 'दर्शन बुक करें'],
  passes: ['My passes', 'నా పాస్‌లు', 'मेरे पास'],
  queue: ['Live queue', 'లైవ్ క్యూ', 'लाइव कतार'],
  map: ['Temple map', 'ఆలయ మ్యాప్', 'मंदिर नक्शा'],
  family: ['Family', 'కుటుంబం', 'परिवार'],
  plan: ['Plan my visit', 'యాత్ర ప్రణాళిక', 'यात्रा योजना'],
  settings: ['Settings', 'సెట్టింగ్‌లు', 'सेटिंग्स'],
  more: ['More', 'మరిన్ని', 'और'],
  signOut: ['Sign out', 'లాగ్ అవుట్', 'साइन आउट'],
  back: ['Back', 'వెనుకకు', 'पीछे'],
  next: ['Continue', 'కొనసాగించు', 'आगे बढ़ें'],
  cancel: ['Cancel', 'రద్దు', 'रद्द करें'],
  close: ['Close', 'మూసివేయి', 'बंद करें'],

  pilgrim: ['Pilgrim', 'భక్తులు', 'श्रद्धालु'],
  staff: ['Temple staff', 'ఆలయ సిబ్బంది', 'मंदिर कर्मी'],
  control: ['Control room', 'కంట్రోల్ రూమ్', 'कंट्रोल रूम'],
  loginTitle: ['Come in through the golden doors', 'బంగారు వాకిలి గుండా లోపలికి రండి', 'स्वर्ण द्वार से भीतर आइए'],
  loginSub: ['Hold your place in the queue, and walk in only when it is your turn.', 'క్యూలో మీ స్థానం ఉంచుకోండి. మీ వంతు వచ్చినప్పుడే లోపలికి రండి.', 'कतार में अपनी जगह रखें और बारी आने पर ही भीतर जाएँ।'],
  mobile: ['Mobile number', 'మొబైల్ సంఖ్య', 'मोबाइल नंबर'],
  sendOtp: ['Send OTP', 'OTP పంపండి', 'OTP भेजें'],
  enterOtp: ['Enter the 6-digit OTP', '6 అంకెల OTP నమోదు చేయండి', '6 अंकों का OTP डालें'],
  openDoors: ['Open the doors', 'తలుపులు తెరవండి', 'द्वार खोलें'],
  demoOtp: ['Demo OTP: {otp}. No SMS is sent.', 'డెమో OTP: {otp}. SMS పంపబడదు.', 'डेमो OTP: {otp}। कोई SMS नहीं भेजा जाता।'],
  codeTexted: ['We texted a code to +91 {mobile}. It can take a minute to arrive.', '+91 {mobile} నంబర్‌కు SMS ద్వారా కోడ్ పంపాం. రావడానికి ఒక నిమిషం పట్టవచ్చు.', 'हमने +91 {mobile} पर SMS से कोड भेजा है। आने में एक मिनट लग सकता है।'],
  sendAgain: ['Send the code again', 'కోడ్ మళ్లీ పంపండి', 'कोड फिर से भेजें'],
  tryDemo: ['Enter as demo pilgrim', 'డెమో భక్తుడిగా ప్రవేశించండి', 'डेमो श्रद्धालु बनकर प्रवेश करें'],
  yourName: ['Your name, since you are new here', 'మీ పేరు (మీరు కొత్తవారు కాబట్టి)', 'आपका नाम (आप नए हैं)'],
  badMobile: ['Enter a 10-digit mobile number.', '10 అంకెల మొబైల్ సంఖ్య నమోదు చేయండి.', '10 अंकों का मोबाइल नंबर डालें।'],
  wrongOtp: ['That OTP does not match. Check it and try again.', 'OTP సరిపోలలేదు. సరిచూసి మళ్లీ ప్రయత్నించండి.', 'OTP मेल नहीं खाता। जाँचकर फिर कोशिश करें।'],
  needName: ['Enter your name to finish.', 'పూర్తి చేయడానికి మీ పేరు నమోదు చేయండి.', 'पूरा करने के लिए अपना नाम भरें।'],
  password: ['Password', 'పాస్‌వర్డ్', 'पासवर्ड'],
  signIn: ['Sign in', 'సైన్ ఇన్', 'साइन इन'],
  opening: ['Opening the doors', 'తలుపులు తెరుచుకుంటున్నాయి', 'द्वार खुल रहे हैं'],
  tryAgain: ['Try again', 'మళ్లీ ప్రయత్నించండి', 'फिर कोशिश करें'],
  slowNet: ['The network is slow. Your saved pass is below.', 'నెట్‌వర్క్ నెమ్మదిగా ఉంది. భద్రపరిచిన మీ పాస్ కింద ఉంది.', 'नेटवर्क धीमा है। आपका सहेजा हुआ पास नीचे है।'],
  savedTitle: ['Your saved pass', 'భద్రపరిచిన మీ పాస్', 'आपका सहेजा हुआ पास'],
  savedHelp: ['It is kept on this phone. Show the QR code at the gate.', 'ఇది ఈ ఫోన్‌లో భద్రంగా ఉంది. గేట్ వద్ద QR కోడ్ చూపించండి.', 'यह इस फ़ोन में सहेजा हुआ है। गेट पर QR कोड दिखाएँ।'],
  keptNote: ['Saved on this phone. It opens even with no network.', 'ఈ ఫోన్‌లో భద్రపరిచాం. నెట్‌వర్క్ లేకపోయినా ఇది తెరుచుకుంటుంది.', 'इस फ़ोन में सहेज लिया गया है। बिना नेटवर्क के भी खुलता है।'],
  install: ['Install the app', 'యాప్ ఇన్‌స్టాల్ చేయండి', 'ऐप इंस्टॉल करें'],
  installHelp: ['Put it on your home screen. Your saved pass then opens with no network.', 'హోమ్ స్క్రీన్‌కు చేర్చండి. నెట్‌వర్క్ లేకపోయినా మీ పాస్ తెరుచుకుంటుంది.', 'इसे होम स्क्रीन पर जोड़ें। फिर बिना नेटवर्क के भी आपका पास खुलेगा।'],
  offlineNote: ['Connection lost. Showing the last information received.', 'కనెక్షన్ తెగింది. చివరిగా అందిన సమాచారం చూపిస్తున్నాం.', 'कनेक्शन टूट गया है। आख़िरी मिली जानकारी दिखाई जा रही है।'],
  crowdNote: ['Queue figures include a made-up demo crowd.', 'క్యూ సంఖ్యలలో డెమో కోసం కల్పిత జనం కూడా ఉన్నారు.', 'कतार के आँकड़ों में डेमो के लिए काल्पनिक भीड़ शामिल है।'],
  staffId: ['Staff ID', 'సిబ్బంది ID', 'कर्मचारी आईडी'],
  useDemoStaff: ['Enter with the demo account', 'డెమో ఖాతాతో ప్రవేశించండి', 'डेमो खाते से प्रवेश करें'],
  ringBell: ['Ring the bell', 'గంట కొట్టండి', 'घंटी बजाएँ'],
  waitNow: ['Slotted Sarva Darshan wait right now', 'ప్రస్తుతం సర్వ దర్శనం వేచి సమయం', 'अभी सर्व दर्शन की प्रतीक्षा'],

  ssd: ['Slotted Sarva Darshan', 'స్లాటెడ్ సర్వ దర్శనం', 'स्लॉटेड सर्व दर्शन'],
  special: ['Special Entry Darshan', 'ప్రత్యేక ప్రవేశ దర్శనం', 'विशेष प्रवेश दर्शन'],
  divya: ['Divya Darshan', 'దివ్య దర్శనం', 'दिव्य दर्शन'],
  priority: ['Senior and differently abled', 'వృద్ధులు, దివ్యాంగులు', 'वरिष्ठ नागरिक और दिव्यांग'],
  ssdNote: ['Free timed token. Reach the gate 30 minutes early.', 'ఉచిత సమయ టోకెన్. 30 నిమిషాల ముందే గేట్‌కు రండి.', 'निःशुल्क समय टोकन। 30 मिनट पहले गेट पर पहुँचें।'],
  specialNote: ['₹300 per person. Traditional dress required.', 'ఒక్కొక్కరికి ₹300. సంప్రదాయ దుస్తులు తప్పనిసరి.', 'प्रति व्यक्ति ₹300। पारंपरिक पोशाक ज़रूरी।'],
  divyaNote: ['For pilgrims who climb on foot.', 'కాలినడకన కొండెక్కే భక్తులకు.', 'पैदल चढ़ने वाले श्रद्धालुओं के लिए।'],
  priorityNote: ['Free, for ages 65+ and pilgrims with disabilities.', 'ఉచితం. 65+ వయస్సు, దివ్యాంగులకు.', 'निःशुल्क। 65+ आयु और दिव्यांगों के लिए।'],

  greeting: ['Govinda, {name}', 'గోవిందా, {name} గారు', 'गोविंदा, {name} जी'],
  journeyTitle: ['Your climb to darshan', 'దర్శనానికి మీ ప్రయాణం', 'दर्शन की आपकी यात्रा'],
  noPass: ['No darshan booked yet', 'ఇంకా దర్శనం బుక్ చేయలేదు', 'अभी कोई दर्शन बुक नहीं'],
  noPassSub: ['Pick a day and a time, and your golden pass appears here.', 'రోజు, సమయం ఎంచుకోండి. మీ బంగారు పాస్ ఇక్కడ కనిపిస్తుంది.', 'दिन और समय चुनें, आपका स्वर्ण पास यहाँ दिखेगा।'],
  darshanIn: ['Darshan in about {t}', 'సుమారు {t}లో దర్శనం', 'लगभग {t} में दर्शन'],
  waitAbout: ['About {t} from the gate to darshan', 'గేట్ నుండి దర్శనం వరకు సుమారు {t}', 'गेट से दर्शन तक लगभग {t}'],
  yourSlot: ['Your slot is {when}', 'మీ స్లాట్: {when}', 'आपका स्लॉट: {when}'],
  reportBy: ['Reach the gate by {t}', '{t} లోపు గేట్‌కు చేరుకోండి', '{t} तक गेट पर पहुँचें'],
  yourWait: ['Your wait', 'మీ వేచి సమయం', 'आपकी प्रतीक्षा'],
  gateToDarshan: ['Gate to darshan', 'గేట్ నుండి దర్శనం', 'गेट से दर्शन'],
  compartment: ['Compartment {n}', 'కంపార్ట్‌మెంట్ {n}', 'कम्पार्टमेंट {n}'],
  peopleAhead: ['{n} pilgrims ahead of you', 'మీ ముందు {n} మంది భక్తులు', 'आपसे आगे {n} श्रद्धालु'],
  runDemo: ['Watch my queue move', 'నా క్యూ కదలడం చూడండి', 'मेरी कतार चलती देखें'],
  runDemoHint: ['Demo speed: about two minutes for the whole climb.', 'డెమో వేగం: మొత్తం ప్రయాణం సుమారు రెండు నిమిషాలు.', 'डेमो गति: पूरी यात्रा लगभग दो मिनट में।'],
  stopDemo: ['Reset the demo', 'డెమో రీసెట్', 'डेमो रीसेट करें'],
  showPass: ['Show my pass', 'నా పాస్ చూపించు', 'मेरा पास दिखाएँ'],
  waitTimes: ['Waiting times right now', 'ప్రస్తుతం వేచి సమయాలు', 'अभी का प्रतीक्षा समय'],
  announcements: ['Announcements', 'ప్రకటనలు', 'घोषणाएँ'],
  listen: ['Read aloud', 'చదివి వినిపించు', 'पढ़कर सुनाएँ'],
  stepOf: ['Step {n} of 7', '7 దశల్లో {n}వది', 'चरण {n} / 7'],
  nextUp: ['Next: {s}', 'తర్వాత: {s}', 'आगे: {s}'],
  // ready-made announcements; the English matches the server's (app/messages.py)
  pre_water: ['Free water and buttermilk are available in every compartment.', 'ప్రతి కంపార్ట్‌మెంట్‌లో ఉచితంగా తాగునీరు, మజ్జిగ అందుబాటులో ఉన్నాయి.', 'हर कम्पार्टमेंट में मुफ़्त पानी और छाछ उपलब्ध है।'],
  pre_children: ['Please keep your children close to you.', 'దయచేసి మీ పిల్లలను మీ దగ్గరే ఉంచుకోండి.', 'कृपया अपने बच्चों को अपने पास रखें।'],
  pre_compartments: ['Compartment gates open in ten minutes.', 'పది నిమిషాల్లో కంపార్ట్‌మెంట్ గేట్లు తెరుచుకుంటాయి.', 'दस मिनट में कम्पार्टमेंट के गेट खुलेंगे।'],
  pre_dress: ['Please wear traditional dress for Special Entry Darshan.', 'ప్రత్యేక ప్రవేశ దర్శనానికి సంప్రదాయ దుస్తులు ధరించండి.', 'विशेष प्रवेश दर्शन के लिए पारंपरिक पोशाक पहनें।'],
  pre_wheelchair: ['Wheelchairs are available for elderly pilgrims. Ask any volunteer.', 'వృద్ధ భక్తులకు వీల్‌చైర్లు అందుబాటులో ఉన్నాయి. ఏ సేవకుడినైనా అడగండి.', 'बुज़ुर्ग श्रद्धालुओं के लिए व्हीलचेयर उपलब्ध हैं। किसी भी स्वयंसेवक से पूछें।'],
  pre_patience: ['Thank you for your patience. The line is moving.', 'మీ ఓర్పుకు ధన్యవాదాలు. క్యూ కదులుతోంది.', 'आपके धैर्य के लिए धन्यवाद। कतार आगे बढ़ रही है।'],

  st0: ['Pass issued', 'పాస్ జారీ', 'पास जारी'],
  st1: ['At the gate', 'గేట్ వద్ద', 'गेट पर'],
  st2: ['Security', 'భద్రతా తనిఖీ', 'सुरक्षा जाँच'],
  st3: ['Compartment', 'కంపార్ట్‌మెంట్', 'कम्पार्टमेंट'],
  st4: ['Queue line', 'క్యూ లైన్', 'कतार'],
  st5: ['Mahadwaram', 'మహాద్వారం', 'महाद्वार'],
  st6: ['Darshan', 'దర్శనం', 'दर्शन'],
  g0: ['Rest or look around. We will remind you here when it is time to leave.', 'విశ్రాంతి తీసుకోండి. బయలుదేరే సమయానికి ఇక్కడ గుర్తు చేస్తాం.', 'आराम करें। निकलने का समय होने पर हम यहीं याद दिलाएँगे।'],
  g1: ['Keep your pass and photo ID ready at the gate.', 'గేట్ వద్ద పాస్, ఫోటో ID సిద్ధంగా ఉంచుకోండి.', 'गेट पर पास और फोटो पहचान पत्र तैयार रखें।'],
  g2: ['Leave phones and bags at the counter. They are not allowed inside.', 'ఫోన్లు, బ్యాగులు కౌంటర్‌లో ఇవ్వండి. లోపలికి అనుమతి లేదు.', 'फ़ोन और बैग काउंटर पर दें। अंदर ले जाना मना है।'],
  g3: ['Sit in your compartment. Water and food are served here.', 'మీ కంపార్ట్‌మెంట్‌లో కూర్చోండి. ఇక్కడ నీరు, ఆహారం అందుతాయి.', 'अपने कम्पार्टमेंट में बैठें। यहाँ पानी और भोजन मिलता है।'],
  g4: ['The line is moving. Keep your family close.', 'క్యూ కదులుతోంది. కుటుంబాన్ని దగ్గరగా ఉంచుకోండి.', 'कतार चल रही है। परिवार को साथ रखें।'],
  g5: ['The great entrance. Darshan is minutes away.', 'మహాద్వారం. దర్శనానికి కొన్ని నిమిషాలే.', 'महाद्वार। दर्शन बस कुछ मिनट दूर।'],
  g6: ['Govinda! Collect your laddu prasadam on the way out.', 'గోవిందా! బయటకు వెళ్తూ లడ్డూ ప్రసాదం తీసుకోండి.', 'गोविंदा! बाहर निकलते समय लड्डू प्रसादम लें।'],

  stepType: ['Which darshan?', 'ఏ దర్శనం?', 'कौन सा दर्शन?'],
  stepDay: ['Which day?', 'ఏ రోజు?', 'कौन सा दिन?'],
  stepTime: ['What time?', 'ఏ సమయం?', 'किस समय?'],
  placesLeft: ['{n} places left', '{n} స్థానాలు మిగిలాయి', '{n} स्थान बचे हैं'],
  full: ['Full', 'నిండింది', 'भर गया'],
  choose: ['Choose', 'ఎంచుకోండి', 'चुनें'],
  bookingSteps: ['Booking steps', 'బుకింగ్ దశలు', 'बुकिंग के चरण'],
  mainMenu: ['Main menu', 'ప్రధాన మెనూ', 'मुख्य मेनू'],
  stepWho: ['Who is coming?', 'ఎవరెవరు వస్తున్నారు?', 'कौन-कौन आ रहा है?'],
  stepReview: ['Check and confirm', 'సరిచూసి నిర్ధారించండి', 'जाँचें और पुष्टि करें'],
  calm: ['Calm', 'ప్రశాంతం', 'शांत'],
  moderate: ['Moderate', 'మధ్యస్థం', 'मध्यम'],
  busy: ['Busy', 'రద్దీ', 'भीड़'],
  holiday: ['Holiday rush', 'సెలవు రద్దీ', 'छुट्टी की भीड़'],
  calmest: ['Calmest that day: {t}', 'ఆ రోజు ప్రశాంత సమయం: {t}', 'उस दिन सबसे शांत: {t}'],
  expectedWait: ['Expected wait', 'అంచనా వేచి సమయం', 'अनुमानित प्रतीक्षा'],
  name: ['Name', 'పేరు', 'नाम'],
  age: ['Age', 'వయస్సు', 'आयु'],
  gender: ['Gender', 'లింగం', 'लिंग'],
  female: ['Female', 'స్త్రీ', 'महिला'],
  male: ['Male', 'పురుషుడు', 'पुरुष'],
  other: ['Other', 'ఇతరులు', 'अन्य'],
  addPerson: ['Add another pilgrim', 'మరొకరిని చేర్చండి', 'एक और श्रद्धालु जोड़ें'],
  remove: ['Remove', 'తీసివేయి', 'हटाएँ'],
  total: ['Total', 'మొత్తం', 'कुल'],
  free: ['Free', 'ఉచితం', 'निःशुल्क'],
  noMoney: ['Demo only. No money is taken and nothing is booked with TTD.', 'ఇది డెమో మాత్రమే. డబ్బు తీసుకోము, TTDలో బుకింగ్ జరగదు.', 'यह केवल डेमो है। कोई पैसा नहीं लिया जाता, टीटीडी में बुकिंग नहीं होती।'],
  confirm: ['Confirm booking', 'బుకింగ్ నిర్ధారించండి', 'बुकिंग पक्की करें'],
  booked: ['Your darshan is booked', 'మీ దర్శనం బుక్ అయింది', 'आपका दर्शन बुक हो गया'],
  needNames: ['Add a name, age and gender for each pilgrim.', 'ప్రతి భక్తుడి పేరు, వయస్సు, లింగం నమోదు చేయండి.', 'हर श्रद्धालु का नाम, आयु और लिंग भरें।'],

  upcoming: ['Coming up', 'రాబోయేవి', 'आगामी'],
  past: ['Past and cancelled', 'గడిచినవి, రద్దైనవి', 'पिछले और रद्द'],
  cancelPass: ['Cancel booking', 'బుకింగ్ రద్దు', 'बुकिंग रद्द करें'],
  confirmCancel: ['Cancel this booking? The slot goes back to other pilgrims.', 'ఈ బుకింగ్ రద్దు చేయాలా? స్లాట్ ఇతర భక్తులకు వెళుతుంది.', 'यह बुकिंग रद्द करें? स्लॉट दूसरों को मिल जाएगा।'],
  keep: ['Keep it', 'ఉంచు', 'रहने दें'],
  print: ['Print pass', 'పాస్ ప్రింట్', 'पास प्रिंट करें'],
  booked_s: ['Booked', 'బుక్ అయింది', 'बुक'],
  checkedIn_s: ['In the queue', 'క్యూలో ఉన్నారు', 'कतार में'],
  completed_s: ['Darshan done', 'దర్శనం పూర్తి', 'दर्शन पूर्ण'],
  cancelled_s: ['Cancelled', 'రద్దు అయింది', 'रद्द'],
  expired_s: ['Expired', 'గడువు ముగిసింది', 'समय समाप्त'],
  noPasses: ['No passes yet.', 'ఇంకా పాస్‌లు లేవు.', 'अभी कोई पास नहीं।'],
  pilgrimsCount: ['Pilgrims: {n}', 'భక్తులు: {n}', 'श्रद्धालु: {n}'],

  complexTitle: ['Vaikuntam Queue Complex', 'వైకుంఠం క్యూ కాంప్లెక్స్', 'वैकुंठम कतार परिसर'],
  complexSub: ['32 compartments, updating as you watch. Yours is ringed in gold.', '32 కంపార్ట్‌మెంట్లు, ప్రత్యక్షంగా. మీది బంగారు వలయంలో.', '32 कम्पार्टमेंट, लाइव। आपका सुनहरे घेरे में।'],
  inQueueNow: ['Pilgrims in the queue', 'క్యూలో ఉన్న భక్తులు', 'कतार में श्रद्धालु'],
  virtualTitle: ['Rest now, we hold your place', 'విశ్రాంతి తీసుకోండి, మీ స్థానం మేం ఉంచుతాం', 'आराम करें, आपकी जगह हम रखेंगे'],
  virtualBody: ['Stay in your room or eat at Annaprasadam. We tell you when to walk to the gate.', 'గదిలో ఉండండి లేదా అన్నప్రసాదం స్వీకరించండి. గేట్‌కు ఎప్పుడు రావాలో చెబుతాం.', 'कमरे में रहें या अन्नप्रसादम लें। गेट पर कब आना है, हम बताएँगे।'],
  remindMe: ['Remind me when to leave', 'బయలుదేరే సమయం గుర్తు చేయి', 'निकलने का समय याद दिलाएँ'],
  reminderOn: ['We will remind you at {t} while this app is open.', 'ఈ యాప్ తెరిచి ఉంటే {t}కి గుర్తు చేస్తాం.', 'ऐप खुला रहे तो हम {t} पर याद दिलाएँगे।'],
  timeToLeave: ['Time to leave. Reach the gate by {t}.', 'బయలుదేరే సమయం అయింది. {t} లోపు గేట్‌కు చేరుకోండి.', 'निकलने का समय हो गया। {t} तक गेट पर पहुँचें।'],
  goNow: ['It is your time. Go to the reporting gate now.', 'మీ సమయం వచ్చింది. ఇప్పుడే రిపోర్టింగ్ గేట్‌కు వెళ్లండి.', 'आपका समय हो गया है। अभी रिपोर्टिंग गेट पर जाएँ।'],
  addCalendar: ['Add to calendar', 'క్యాలెండర్‌లో చేర్చు', 'कैलेंडर में जोड़ें'],
  calendarHint: ['The calendar alarm rings even when this app is closed.', 'యాప్ మూసినా క్యాలెండర్ అలారం మోగుతుంది.', 'ऐप बंद हो तब भी कैलेंडर का अलार्म बजेगा।'],
  icsTitle: ['Darshan: reach the gate ({code})', 'దర్శనం: గేట్‌కు చేరుకోండి ({code})', 'दर्शन: गेट पर पहुँचें ({code})'],
  icsBody: ['Show your pass and photo ID at the reporting gate.', 'రిపోర్టింగ్ గేట్ వద్ద పాస్, ఫోటో ID చూపించండి.', 'रिपोर्टिंग गेट पर पास और फोटो पहचान पत्र दिखाएँ।'],
  shareLink: ['Check-in link', 'చెక్-ఇన్ లింక్', 'चेक-इन लिंक'],
  shareExplain: ['{name} opens this on their own phone to say where they are, or to ask to be found. No app or sign-in needed.', '{name} తమ ఫోన్‌లో ఇది తెరిచి, ఎక్కడున్నారో చెప్పవచ్చు లేదా వెతకమని అడగవచ్చు. యాప్ గానీ సైన్-ఇన్ గానీ అక్కర్లేదు.', '{name} अपने फ़ोन पर इसे खोलकर बता सकते हैं कि वे कहाँ हैं, या मदद माँग सकते हैं। न ऐप चाहिए, न साइन-इन।'],
  copyLink: ['Copy link', 'లింక్ కాపీ చేయి', 'लिंक कॉपी करें'],
  linkCopied: ['Link copied', 'లింక్ కాపీ అయింది', 'लिंक कॉपी हो गया'],
  shareNow: ['Share', 'పంపు', 'भेजें'],
  whereIs: ['Where is {name}?', '{name} ఎక్కడున్నారు?', '{name} कहाँ हैं?'],
  seenAt: ['Updated {t}', '{t}కి తెలిసింది', '{t} पर पता चला'],
  ciHello: ['{name}, where are you?', '{name}, మీరు ఎక్కడున్నారు?', '{name}, आप कहाँ हैं?'],
  ciSub: ['Tap the place you are at. {family} sees it at once.', 'మీరున్న చోటును నొక్కండి. {family}కి వెంటనే తెలుస్తుంది.', 'जहाँ आप हैं वह जगह दबाएँ। {family} को तुरंत दिखेगा।'],
  ciSaved: ['{family} can see that you are at: {zone}.', 'మీరు ఇక్కడ ఉన్నారని {family}కి తెలిసింది: {zone}.', '{family} को दिख रहा है कि आप यहाँ हैं: {zone}।'],
  ciLost: ['I am lost, help me', 'నేను తప్పిపోయాను, సహాయం చేయండి', 'मैं बिछड़ गया हूँ, मदद करें'],
  ciTold: ['Your family and the volunteers have been told. Stay where you are.', 'మీ కుటుంబానికి, సేవకులకు తెలియజేశాం. మీరున్న చోటే ఉండండి.', 'आपके परिवार और स्वयंसेवकों को बता दिया गया है। वहीं रहें।'],
  ciBad: ['This link no longer works. Ask your family for a new one.', 'ఈ లింక్ ఇక పని చేయదు. కొత్తది పంపమని మీ కుటుంబాన్ని అడగండి.', 'यह लिंक अब काम नहीं करता। परिवार से नया लिंक माँगें।'],
  skip: ['Skip to content', 'ముఖ్య భాగానికి వెళ్లు', 'मुख्य भाग पर जाएँ'],
  bigQr: ['Large QR for the gate', 'గేట్ కోసం పెద్ద QR', 'गेट के लिए बड़ा QR'],
  brightness: ['Turn your screen brightness up.', 'స్క్రీన్ వెలుతురు పెంచండి.', 'स्क्रीन की रोशनी बढ़ाएँ।'],
  thinking: ['Thinking…', 'ఆలోచిస్తున్నాను…', 'सोच रहा हूँ…'],
  aiAnswer: ['AI answer. Check important details with TTD.', 'AI సమాధానం. ముఖ్యమైన వివరాలు TTDతో నిర్ధారించుకోండి.', 'AI का जवाब। ज़रूरी बातें टीटीडी से पक्की करें।'],
  yesDo: ['Yes, do it', 'అవును, చేయి', 'हाँ, करें'],
  noThanks: ['No', 'వద్దు', 'नहीं'],

  mapTitle: ['Find your way', 'దారి తెలుసుకోండి', 'रास्ता खोजें'],
  mapSub: ['Tap a place to see how busy it is and how to walk there.', 'ఒక స్థలాన్ని తాకి రద్దీ, దారి చూడండి.', 'किसी जगह पर टैप करें, भीड़ और रास्ता देखें।'],
  youAreHere: ['You are here', 'మీరు ఇక్కడ', 'आप यहाँ'],
  yourWalk: ['Your walk', 'మీ నడక మార్గం', 'आपका रास्ता'],
  queueRoute: ['Darshan queue', 'దర్శనం క్యూ', 'दर्शन कतार'],
  walkMins: ['About {n} minutes on foot', 'నడిస్తే సుమారు {n} నిమిషాలు', 'पैदल लगभग {n} मिनट'],
  z_busstand: ['Bus stand', 'బస్ స్టాండ్', 'बस स्टैंड'],
  z_footpath: ['Footpath arrival', 'కాలినడక మార్గం', 'पैदल मार्ग'],
  z_gate: ['Reporting gate', 'రిపోర్టింగ్ గేట్', 'रिपोर्टिंग गेट'],
  z_security: ['Security check', 'భద్రతా తనిఖీ', 'सुरक्षा जाँच'],
  z_complex: ['Queue complex', 'క్యూ కాంప్లెక్స్', 'कतार परिसर'],
  z_lines: ['Queue lines', 'క్యూ లైన్లు', 'कतार मार्ग'],
  z_mahadwaram: ['Mahadwaram', 'మహాద్వారం', 'महाद्वार'],
  z_temple: ['Srivari temple', 'శ్రీవారి ఆలయం', 'श्रीवारी मंदिर'],
  z_laddu: ['Laddu counters', 'లడ్డూ కౌంటర్లు', 'लड्डू काउंटर'],
  z_annaprasadam: ['Annaprasadam hall', 'అన్నప్రసాదం భవనం', 'अन्नप्रसादम भवन'],
  z_medical: ['Medical centre', 'వైద్య కేంద్రం', 'चिकित्सा केंद्र'],
  z_tonsure: ['Kalyanakatta (tonsure)', 'కల్యాణకట్ట', 'कल्याणकट्टा (मुंडन)'],
  z_pushkarini: ['Swami Pushkarini', 'స్వామి పుష్కరిణి', 'स्वामी पुष्करिणी'],

  familyTitle: ['Keep your family together', 'కుటుంబాన్ని కలిసి ఉంచండి', 'परिवार को साथ रखें'],
  familySub: ['See where everyone is. If someone gets separated, one tap tells the volunteers.', 'అందరూ ఎక్కడున్నారో చూడండి. ఎవరైనా తప్పిపోతే ఒక్క నొక్కుతో సేవకులకు తెలుస్తుంది.', 'देखें कौन कहाँ है। कोई बिछड़ जाए तो एक टैप से स्वयंसेवकों को खबर।'],
  addMember: ['Add family member', 'సభ్యుడిని చేర్చండి', 'सदस्य जोड़ें'],
  relation: ['Relation', 'బంధుత్వం', 'रिश्ता'],
  separated: ['We got separated', 'తప్పిపోయారు', 'बिछड़ गए'],
  found: ['Found, all safe', 'దొరికారు, క్షేమం', 'मिल गए, सब ठीक'],
  missingNote: ['The control room has an alert for the {zone}. Stay where you are.', 'కంట్రోల్ రూమ్‌కు {zone} హెచ్చరిక చేరింది. మీరున్న చోటే ఉండండి.', 'कंट्रोल रूम को {zone} का अलर्ट मिल गया है। वहीं रहें।'],
  sos: ['Emergency help', 'అత్యవసర సహాయం', 'आपातकालीन मदद'],
  sosAsk: ['What do you need?', 'ఏ సహాయం కావాలి?', 'क्या मदद चाहिए?'],
  sosMedical: ['Medical', 'వైద్యం', 'चिकित्सा'],
  sosLost: ['Lost person', 'తప్పిపోయిన వ్యక్తి', 'लापता व्यक्ति'],
  sosSafety: ['Safety', 'భద్రత', 'सुरक्षा'],
  sosSent: ['Your alert is now on the control room screen.', 'మీ హెచ్చరిక కంట్రోల్ రూమ్ తెరపై ఉంది.', 'आपका अलर्ट कंट्रोल रूम की स्क्रीन पर है।'],
  sosDemo: ['This is a demo and nobody is sent. In a real emergency, tell the nearest volunteer or call 112.', 'ఇది డెమో మాత్రమే, ఎవరినీ పంపరు. నిజమైన అత్యవసరంలో సమీప సేవకుడికి చెప్పండి లేదా 112కి కాల్ చేయండి.', 'यह डेमो है, कोई नहीं भेजा जाता। असली आपात स्थिति में पास के स्वयंसेवक को बताएँ या 112 पर कॉल करें।'],

  planTitle: ['Plan your whole pilgrimage', 'మీ యాత్ర మొత్తం ప్రణాళిక', 'पूरी यात्रा की योजना'],
  planEmpty: ['Your day appears here, step by step.', 'మీ రోజు ప్రణాళిక ఇక్కడ దశలవారీగా కనిపిస్తుంది.', 'आपके दिन की योजना यहाँ क्रम से दिखेगी।'],
  planSub: ['Tell us when you reach Tirupati. We arrange the day around your darshan.', 'తిరుపతికి ఎప్పుడు చేరుతారో చెప్పండి. దర్శనం చుట్టూ రోజంతా సర్దుతాం.', 'बताइए तिरुपति कब पहुँचेंगे। दर्शन के हिसाब से पूरा दिन तय करेंगे।'],
  arriveAt: ['I reach Tirupati at', 'తిరుపతికి చేరే సమయం', 'तिरुपति पहुँचने का समय'],
  onFoot: ['Climb on foot', 'కాలినడకన', 'पैदल चढ़ाई'],
  byRoad: ['Go by road', 'రోడ్డు మార్గంలో', 'सड़क से'],
  wantTonsure: ['Offer hair (tonsure)', 'తలనీలాల సమర్పణ', 'केश दान (मुंडन)'],
  wantFood: ['Eat at Annaprasadam', 'అన్నప్రసాదం స్వీకరణ', 'अन्नप्रसादम'],
  makePlan: ['Make my plan', 'ప్రణాళిక తయారు చేయి', 'योजना बनाएँ'],
  p_arrive: ['Arrive in Tirupati', 'తిరుపతికి చేరుకోండి', 'तिरुपति पहुँचें'],
  p_climb: ['Climb from Alipiri, about 3,550 steps', 'అలిపిరి నుండి కాలినడక, సుమారు 3,550 మెట్లు', 'अलिपिरि से चढ़ाई, लगभग 3,550 सीढ़ियाँ'],
  p_road: ['Ride up to Tirumala', 'తిరుమలకు బస్సులో వెళ్లండి', 'सड़क से तिरुमला जाएँ'],
  p_tonsure: ['Tonsure at Kalyanakatta', 'కల్యాణకట్టలో తలనీలాలు', 'कल्याणकट्टा में मुंडन'],
  p_bath: ['Bathe and change into traditional dress', 'స్నానం చేసి సంప్రదాయ దుస్తులు ధరించండి', 'स्नान कर पारंपरिक वस्त्र पहनें'],
  p_food: ['Meal at Annaprasadam', 'అన్నప్రసాదం స్వీకరించండి', 'अन्नप्रसादम में भोजन'],
  p_gate: ['Reach the reporting gate', 'రిపోర్టింగ్ గేట్‌కు చేరుకోండి', 'रिपोर्टिंग गेट पर पहुँचें'],
  p_darshan: ['Darshan of Sri Venkateswara', 'శ్రీ వేంకటేశ్వరుని దర్శనం', 'श्री वेंकटेश्वर के दर्शन'],
  p_laddu: ['Collect laddu prasadam', 'లడ్డూ ప్రసాదం తీసుకోండి', 'लड्डू प्रसादम लें'],
  p_return: ['Head back down the hill', 'కొండ దిగి తిరుగు ప్రయాణం', 'पहाड़ी से वापसी'],
  bookThisSlot: ['Book this slot', 'ఈ స్లాట్ బుక్ చేయి', 'यह स्लॉट बुक करें'],

  language: ['Language', 'భాష', 'भाषा'],
  look: ['Look', 'రూపం', 'रूप'],
  dawn: ['Dawn', 'ఉదయం', 'भोर'],
  night: ['Night', 'రాత్రి', 'रात'],
  elder: ['Easy reading', 'సులభ పఠనం', 'आसान पढ़ाई'],
  elderHelp: ['Bigger text and stronger contrast.', 'పెద్ద అక్షరాలు, స్పష్టమైన రంగులు.', 'बड़े अक्षर और साफ़ रंग।'],
  sounds: ['Temple sounds', 'ఆలయ ధ్వనులు', 'मंदिर की ध्वनियाँ'],
  speak: ['Read replies aloud', 'సమాధానాలు వినిపించు', 'जवाब बोलकर सुनाएँ'],
  fbTitle: ['How was your darshan?', 'మీ దర్శనం ఎలా జరిగింది?', 'आपका दर्शन कैसा रहा?'],
  tapLamp: ['Light the lamps to rate', 'రేటింగ్ ఇవ్వడానికి దీపాలు వెలిగించండి', 'रेटिंग देने के लिए दीप जलाएँ'],
  fbComment: ['Anything else to tell us?', 'ఇంకేమైనా చెప్పాలా?', 'और कुछ बताना है?'],
  fbSend: ['Send feedback', 'అభిప్రాయం పంపండి', 'राय भेजें'],
  fbThanks: ['Thank you. The control room can read it now.', 'ధన్యవాదాలు. కంట్రోల్ రూమ్ ఇప్పుడు చూడగలదు.', 'धन्यवाद। कंट्रोल रूम अब इसे देख सकता है।'],
  tagWait: ['Short wait', 'తక్కువ నిరీక్షణ', 'कम इंतज़ार'],
  tagSevaks: ['Kind volunteers', 'దయగల సేవకులు', 'अच्छे स्वयंसेवक'],
  tagClean: ['Clean compartments', 'శుభ్రమైన గదులు', 'साफ़ कम्पार्टमेंट'],
  tagWater: ['Drinking water', 'తాగునీరు', 'पीने का पानी'],
  tagToilets: ['Toilets', 'మరుగుదొడ్లు', 'शौचालय'],
  tagCrowd: ['Crowding', 'రద్దీ', 'भीड़'],

  guide: ['Seva Mitra', 'సేవా మిత్ర', 'सेवा मित्र'],
  guideSub: ['Your queue helper', 'మీ క్యూ సహాయకుడు', 'आपका कतार सहायक'],
  ask: ['Ask about waiting time, booking, your pass', 'వేచి సమయం, బుకింగ్, పాస్ గురించి అడగండి', 'प्रतीक्षा, बुकिंग, पास के बारे में पूछें'],
  send: ['Send', 'పంపు', 'भेजें'],
  voiceTitle: ['Voice seva', 'వాయిస్ సేవ', 'वॉइस सेवा'],
  tapSpeak: ['Tap and speak', 'నొక్కి మాట్లాడండి', 'टैप करें और बोलें'],
  listening: ['Listening', 'వింటున్నాను', 'सुन रहा हूँ'],
  trySaying: ['Try saying', 'ఇలా అనండి', 'ऐसे बोलें'],
  typeCommand: ['Or type a command', 'లేదా టైప్ చేయండి', 'या टाइप करें'],
  voiceUnsupported: ['This browser cannot listen. Type below, or open the app in Chrome or Edge.', 'ఈ బ్రౌజర్ వినలేదు. కింద టైప్ చేయండి, లేదా Chrome/Edgeలో తెరవండి.', 'यह ब्राउज़र सुन नहीं सकता। नीचे टाइप करें, या Chrome/Edge में खोलें।'],
  micBlocked: ['The microphone is blocked. Allow it in the browser, or type below.', 'మైక్రోఫోన్ నిరోధించబడింది. అనుమతించండి లేదా టైప్ చేయండి.', 'माइक्रोफ़ोन बंद है। अनुमति दें या टाइप करें।'],
  voiceNetwork: ['The speech service cannot be reached from this browser. Type below instead.', 'ఈ బ్రౌజర్‌లో స్పీచ్ సేవ అందుబాటులో లేదు. కింద టైప్ చేయండి.', 'इस ब्राउज़र से स्पीच सेवा नहीं मिल रही। नीचे टाइप करें।'],
  noSpeech: ['I did not hear anything. Tap and try again.', 'ఏమీ వినిపించలేదు. మళ్లీ ప్రయత్నించండి.', 'कुछ सुनाई नहीं दिया। फिर से कोशिश करें।'],

  // what the server can refuse, by its error code
  err_offline: ['The server cannot be reached. Check your connection.', 'సర్వర్ అందుబాటులో లేదు. మీ కనెక్షన్ చూడండి.', 'सर्वर तक पहुँच नहीं हो पा रही। अपना कनेक्शन जाँचें।'],
  err_server: ['Something went wrong. Try again.', 'ఏదో పొరపాటు జరిగింది. మళ్లీ ప్రయత్నించండి.', 'कुछ गड़बड़ हो गई। फिर कोशिश करें।'],
  err_invalid: ['Check what you typed and try again.', 'మీరు నమోదు చేసినవి సరిచూసి మళ్లీ ప్రయత్నించండి.', 'आपने जो भरा है उसे जाँचकर फिर कोशिश करें।'],
  err_try_again: ['That did not go through. Try again.', 'అది పూర్తి కాలేదు. మళ్లీ ప్రయత్నించండి.', 'वह पूरा नहीं हुआ। फिर कोशिश करें।'],
  err_signed_out: ['Your sign-in has ended. Sign in again.', 'మీ సైన్-ఇన్ ముగిసింది. మళ్లీ సైన్ ఇన్ చేయండి.', 'आपका साइन-इन खत्म हो गया। फिर से साइन इन करें।'],
  err_too_many: ['Too many tries. Wait a few minutes.', 'చాలా ప్రయత్నాలు అయ్యాయి. కొన్ని నిమిషాలు ఆగండి.', 'बहुत सारी कोशिशें हो गईं। कुछ मिनट रुकें।'],
  err_otp_expired: ['That OTP has expired. Go back and send a new one.', 'OTP గడువు ముగిసింది. కొత్తది పంపండి.', 'OTP की समय सीमा खत्म हो गई। नया भेजें।'],
  err_otp_tries: ['Too many wrong tries. Ask for a new OTP.', 'చాలాసార్లు తప్పుగా ప్రయత్నించారు. కొత్త OTP పంపండి.', 'बहुत बार गलत कोशिश हुई। नया OTP भेजें।'],
  err_wrong_otp: ['That OTP does not match. Check it and try again.', 'OTP సరిపోలలేదు. సరిచూసి మళ్లీ ప్రయత్నించండి.', 'OTP मेल नहीं खाता। जाँचकर फिर कोशिश करें।'],
  err_no_sms: ['SMS is not set up on this server, so no code can be sent.', 'ఈ సర్వర్‌లో SMS సెటప్ లేదు, కాబట్టి OTP పంపలేము.', 'इस सर्वर पर SMS चालू नहीं है, इसलिए OTP नहीं भेजा जा सकता।'],
  err_sms_unverified: ['This demo can only text numbers its owner has verified. Use Continue with Google instead.', 'ఈ డెమో దాని యజమాని ధృవీకరించిన నంబర్లకు మాత్రమే SMS పంపగలదు. బదులుగా Googleతో సైన్ ఇన్ చేయండి.', 'यह डेमो सिर्फ़ उन्हीं नंबरों पर SMS भेज सकता है जिन्हें इसके मालिक ने वेरिफ़ाई किया है। इसकी जगह Google से साइन इन करें।'],
  err_sms_limit: ['No more codes can be texted today. Use Continue with Google instead.', 'ఈ రోజుకు ఇక SMS కోడ్‌లు పంపలేము. బదులుగా Googleతో సైన్ ఇన్ చేయండి.', 'आज और SMS कोड नहीं भेजे जा सकते। इसकी जगह Google से साइन इन करें।'],
  err_sms_failed: ['The SMS could not be sent. Try again in a moment.', 'SMS పంపలేకపోయాం. కాసేపటి తర్వాత మళ్లీ ప్రయత్నించండి.', 'SMS नहीं भेजा जा सका। थोड़ी देर बाद फिर कोशिश करें।'],
  err_sms_check: ['The code could not be checked just now. Try again in a moment.', 'ఇప్పుడు కోడ్‌ను సరిచూడలేకపోయాం. కాసేపటి తర్వాత మళ్లీ ప్రయత్నించండి.', 'अभी कोड जाँचा नहीं जा सका। थोड़ी देर बाद फिर कोशिश करें।'],
  err_bad_login: ['That ID and password do not match.', 'ID, పాస్‌వర్డ్ సరిపోలలేదు.', 'आईडी और पासवर्ड मेल नहीं खाते।'],
  err_slot_full: ['That time is full. Pick another time.', 'ఆ సమయం నిండిపోయింది. వేరే సమయం ఎంచుకోండి.', 'वह समय भर चुका है। दूसरा समय चुनें।'],
  err_day_taken: ['You already have a pass for this day. Cancel it before booking again.', 'ఈ రోజుకు మీకు ఇప్పటికే పాస్ ఉంది. మళ్లీ బుక్ చేసే ముందు దాన్ని రద్దు చేయండి.', 'इस दिन के लिए आपके पास पहले से पास है। दोबारा बुक करने से पहले उसे रद्द करें।'],
  err_past_slot: ['That time has passed. Pick a later time.', 'ఆ సమయం గడిచిపోయింది. తర్వాతి సమయం ఎంచుకోండి.', 'वह समय बीत चुका है। बाद का समय चुनें।'],
  err_date_range: ['Booking is not open for that day yet.', 'ఆ రోజుకు బుకింగ్ ఇంకా తెరవలేదు.', 'उस दिन की बुकिंग अभी खुली नहीं है।'],
  err_not_cancellable: ['This pass can no longer be cancelled.', 'ఈ పాస్‌ను ఇక రద్దు చేయలేరు.', 'यह पास अब रद्द नहीं हो सकता।'],
  err_family_full: ['You cannot add more family members.', 'ఇంకా కుటుంబ సభ్యులను చేర్చలేరు.', 'और सदस्य नहीं जोड़े जा सकते।'],
} satisfies Record<string, [string, string, string]>;

export type Key = keyof typeof S;
const INDEX: Record<Lang, 0 | 1 | 2> = { en: 0, te: 1, hi: 2 };
export const LOCALE: Record<Lang, string> = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' };

export function translate(lang: Lang, key: Key, vars?: Record<string, string | number>) {
  let text: string = S[key][INDEX[lang]];
  if (vars) for (const [k, v] of Object.entries(vars)) text = text.replace(`{${k}}`, String(v));
  return text;
}

/** A refused or failed action, in words the person can read. */
export function errorText(lang: Lang, error: unknown) {
  const code = error instanceof ApiError ? error.code : 'server';
  const key = `err_${code}` as Key;
  if (key in S) return translate(lang, key);
  return lang === 'en' && error instanceof ApiError ? error.message : translate(lang, 'err_server');
}

export function formatDuration(lang: Lang, minutes: number) {
  const total = Math.max(1, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  const [hu, mu] = lang === 'te' ? ['గం', 'ని'] : lang === 'hi' ? ['घं', 'मि'] : ['h', 'min'];
  if (!h) return `${m} ${mu}`;
  return m ? `${h} ${hu} ${m} ${mu}` : `${h} ${hu}`;
}
export const formatTime = (lang: Lang, d: Date | number) =>
  new Intl.DateTimeFormat(LOCALE[lang], { hour: 'numeric', minute: '2-digit' }).format(d);
export const formatDay = (lang: Lang, d: Date) =>
  new Intl.DateTimeFormat(LOCALE[lang], { weekday: 'short', day: 'numeric', month: 'short' }).format(d);
export const formatHour = (lang: Lang, hour: number) =>
  new Intl.DateTimeFormat(LOCALE[lang], { hour: 'numeric' }).format(new Date(2000, 0, 1, hour));
export const formatNumber = (n: number) => new Intl.NumberFormat('en-IN').format(Math.round(n));

export const PRESETS = ['water', 'children', 'compartments', 'dress', 'wheelchair', 'patience'] as const;

/** An announcement in the reader's language, when it is a ready-made one or comes translated. */
export function announcementText(lang: Lang, a: { text: string; preset?: string; te?: string; hi?: string }) {
  if (a.preset && `pre_${a.preset}` in S) return translate(lang, `pre_${a.preset}` as Key);
  return (lang === 'te' && a.te) || (lang === 'hi' && a.hi) || a.text;
}

// what the server writes in English, matched back to words the reader's language has
const AUDIT: Record<string, Key> = {
  'Changed queue settings': 'a_settings',
  'Restored normal settings': 'a_restored',
  'Raised an alert': 'a_raised',
  'Updated an alert': 'a_updated',
  'Sent an announcement': 'a_announced',
  'Changed the team': 'a_team',
  'Reset the demo data': 'a_reset',
  'Cancelled a booking': 'a_cancelled',
};
const DUTIES: Record<string, Key> = {
  'Gate verification': 'd_gate',
  'Compartment care': 'd_comp',
  'Water and food': 'd_water',
  Medical: 'd_medical',
  'Queue lines': 'd_lines',
  'Help desk': 'd_help',
  Security: 'd_security',
  'Laddu counters': 'd_laddu',
};
const TAG_WORDS: Record<string, Key> = {
  'Short wait': 'tagWait',
  'Kind volunteers': 'tagSevaks',
  'Clean compartments': 'tagClean',
  'Drinking water': 'tagWater',
  Toilets: 'tagToilets',
  Crowding: 'tagCrowd',
};
const known = (words: Record<string, Key>, lang: Lang, text: string) => (words[text] ? translate(lang, words[text]) : text);
export const auditText = (lang: Lang, action: string) => known(AUDIT, lang, action);
export const dutyText = (lang: Lang, duty: string) => known(DUTIES, lang, duty);
export const tagText = (lang: Lang, tag: string) => known(TAG_WORDS, lang, tag);

/** An alert in the reader's language when the system wrote it; typed ones stay as typed. */
export function alertText(lang: Lang, a: { title: string; code?: string; subject?: string }) {
  const key = `al_${a.code}` as Key;
  return a.code && key in S ? translate(lang, key, { name: a.subject ?? '' }) : a.title;
}

/** The gate's answer in the reader's language. `note` is the server's English, used if the reason is new. */
export function gateText(lang: Lang, reason: string | null | undefined, params: Record<string, string | number | boolean> = {}, note = '') {
  const key = `why_${reason}` as Key;
  if (!reason || !(key in S)) return note;
  const vars: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(params)) if (typeof value !== 'boolean') vars[name] = value;
  if (typeof params.date === 'string') vars.when = `${formatDay(lang, parseKey(params.date))}, ${formatHour(lang, Number(params.hour))}`;
  if (params.opens) vars.opens = formatTime(lang, Number(params.opens));
  if (params.closes) vars.closes = formatTime(lang, Number(params.closes));
  if (params.why) vars.why = String(params.why);
  const extra = [params.typed && reason === 'admit' ? translate(lang, 'gate_typedNote') : '', params.offline ? translate(lang, 'gate_offlineNote') : ''];
  return [translate(lang, key, vars), ...extra].filter(Boolean).join(' ');
}

export function useT() {
  const { lang } = usePrefs();
  return useMemo(
    () => ({
      lang,
      t: (key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars),
      duration: (min: number) => formatDuration(lang, min),
      time: (d: Date | number) => formatTime(lang, d),
      day: (d: Date) => formatDay(lang, d),
      hour: (h: number) => formatHour(lang, h),
    }),
    [lang],
  );
}
