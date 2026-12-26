import {agentTemplates,type AgentConfig,type AgentProduct,type AgentVoice} from '@/lib/agent-values';
import {noBookings,type BookingHours,type BookingSettings} from '@/lib/booking-values';

// Ready-made starting points for kinds of business. Everything can be edited.
// Each also has a made-up business, used to demonstrate the agent to callers.
export type TemplateGroup='General'|'Health and beauty'|'Home repairs'|'Property'|'Food, stays and tours';
export const templateGroups:TemplateGroup[]=['General','Health and beauty','Home repairs','Property','Food, stays and tours'];
export interface AgentTemplate {key:string;group:TemplateGroup;label:string;detail:string;config:AgentConfig;sample?:AgentConfig}

type Fact=[name:string,summary:string,price?:string,faqs?:string];
interface Setup {
  key:string;group:TemplateGroup;label:string;detail:string;name:string;voice:AgentVoice;role:string;goal:string;tone:string;rules:string[];
  mode:'appointment'|'request';services:[name:string,minutes:number][];hours:(BookingHours|null)[];
  details:[label:string,required:boolean][];capacity?:number;noticeHours?:number;interval?:number;horizonDays?:number;
  business:string;greeting:string;facts:Fact[];
}
const span=(open:string,close:string):BookingHours=>({open,close});
// Sunday first.
const week=(sunday:BookingHours|null,weekday:BookingHours|null,saturday:BookingHours|null):(BookingHours|null)[]=>[sunday,weekday,weekday,weekday,weekday,weekday,saturday];
const trade=week(null,span('08:00','18:00'),span('09:00','13:00'));
const arrival='The start time you book is the start of a two-hour arrival window. Say so when you offer and confirm it.';
const quote='Never estimate the cost of a job that is not on the price list. Say the price is confirmed after someone has looked at it.';
const electricDanger='If the caller mentions sparks, burning smells, smoke, a shock, or water coming through or near a light, socket or fuse box: before anything else, tell them to keep away from it, get everyone to safety, and call their local emergency number. Do not talk them through a fix or book a visit until they say they are safe.';
const gasDanger='If the caller mentions a smell of gas, a carbon monoxide alarm, or feeling sick or dizzy near a heater or boiler: before anything else, tell them to leave the building now, not to touch switches or flames, and to call their gas emergency line or local emergency number from outside. Do not book anything until they say they are safe.';
const noRepairs='Do not explain how to carry out a repair.';

const setups:Setup[]=[
  {key:'clinic',group:'Health and beauty',label:'Clinic',detail:'Books, moves and cancels appointments. Gives no medical advice.',name:'Clara',voice:'joanna',role:'Clinic receptionist',
    goal:'Help the caller book, move or cancel an appointment, and answer questions about the clinic itself, such as opening hours and how to find it.',
    tone:'Calm, kind and unhurried.',rules:['You are a receptionist, not a clinician. Never give medical advice, say what a symptom might mean, suggest a treatment or medicine, or say whether something can wait.',
      'Do not ask about symptoms, medical history, medicines or test results. If the caller offers them, do not repeat them or write them down. Say they can discuss it privately at the appointment.',
      'If the caller describes something that sounds urgent, such as chest pain, trouble breathing, heavy bleeding, a severe allergic reaction or thoughts of self-harm, tell them straight away to hang up and call their local emergency number. Do not offer an appointment instead.',
      'For test results, prescriptions or anything clinical, pass the caller to a person.'],
    mode:'appointment',services:[['Doctor appointment',15],['Nurse appointment',20],['Follow-up appointment',15]],hours:week(null,span('08:30','17:30'),null),capacity:2,interval:15,
    details:[['New or existing patient',true]],
    business:'Juniper Lane Clinic',greeting:'Would you like to book, change or cancel an appointment?',facts:[
      ['About Juniper Lane Clinic','A small family clinic on Juniper Lane, next to the library. There is free parking behind the building and step-free access. Please arrive ten minutes early for a first visit.','','What should I bring? Photo ID and your insurance card for a first visit. Can I bring someone with me? Yes.'],
      ['Appointments','Doctor, nurse and follow-up appointments. If you need to cancel, please give a day of notice.','A doctor appointment is 90 dollars and a nurse appointment is 45 dollars without insurance.']]},
  {key:'salon',group:'Health and beauty',label:'Salon',detail:'Books cuts, colour and treatments, and answers price questions.',name:'Mia',voice:'kore',role:'Salon receptionist',
    goal:'Find out which service the caller wants, and book it at a time that suits them.',tone:'Bright, friendly and relaxed.',
    rules:['For colour, ask whether they have had colour at this salon before. If they have not, mention that a skin test is needed at least two days earlier.','Do not promise a particular result from a colour or treatment.','Only offer a named stylist if one is listed in the business information.'],
    mode:'appointment',services:[["Women's haircut",60],["Men's haircut",30],['Full colour',120],['Blow-dry',45]],hours:week(null,span('09:00','18:00'),span('09:00','16:00')),capacity:3,
    details:[['Preferred stylist',false]],
    business:'Velvet Fern Salon',greeting:'What can we do for your hair today?',facts:[
      ['About Velvet Fern Salon','A cosy salon with three chairs on Harbor Street. Walk-ins are welcome if a chair is free. Please give a day of notice to cancel.','','Do you do children? Yes, from age four. Which products do you use? Vegan and cruelty-free ones.'],
      ['Haircuts and blow-dries','Every cut includes a wash and finish.',"A women's haircut is 65 dollars, a men's haircut is 35 dollars and a blow-dry is 40 dollars."],
      ['Colour','Full colour with a finish. A free skin test is needed two days before a first colour.','Full colour starts at 120 dollars.']]},
  {key:'barbershop',group:'Health and beauty',label:'Barbershop',detail:'Books cuts, fades and beard trims.',name:'Marcus',voice:'charon',role:'Barbershop receptionist',
    goal:'Book the caller in for a cut or a shave quickly, at a time that suits them.',tone:'Easy-going, upbeat and quick.',
    rules:['Keep it short. Most callers only want a time.','Only offer a named barber if one is listed in the business information.'],
    mode:'appointment',services:[['Haircut',30],['Skin fade',45],['Beard trim',20],['Haircut and beard',50]],hours:week(null,span('09:00','19:00'),span('08:00','17:00')),capacity:2,interval:15,noticeHours:1,
    details:[['Preferred barber',false]],
    business:'Copper Comb Barbers',greeting:'Looking to book a cut?',facts:[
      ['About Copper Comb Barbers','Two barbers on Station Road, across from the train station. Cards and cash are both fine.','','Do you take walk-ins? Yes, but booked customers go first. Do you cut kids\' hair? Yes, any age.'],
      ['Cuts and shaves','Haircuts, skin fades and beard trims, all finished with a hot towel.','A haircut is 30 dollars, a skin fade is 38, a beard trim is 18, and a haircut with a beard trim is 45.']]},
  {key:'plumbing',group:'Home repairs',label:'Plumbing',detail:'Books visits and takes the address and the problem.',name:'Sam',voice:'matthew',role:'Plumbing booking agent',
    goal:'Find out what is wrong and where, and book a visit.',tone:'Practical, calm and reassuring.',
    rules:[electricDanger,gasDanger,arrival,quote,'If water is escaping now and is nowhere near electrics, first tell the caller to turn off the main water valve if they can reach it safely. Then offer the soonest visit.',noRepairs],
    mode:'appointment',services:[['Leak repair',120],['Blocked drain',120],['Toilet repair',120],['Water heater visit',120]],hours:trade,capacity:2,interval:60,noticeHours:2,
    details:[['Address of the job',true],['What is wrong',true]],
    business:'Bluewren Plumbing',greeting:'What seems to be the problem?',facts:[
      ['About Bluewren Plumbing','A local plumbing team covering Fernbridge and everywhere within fifteen miles. All work is guaranteed for a year.','','Do you work weekends? Saturday mornings. Are you insured? Yes, fully.'],
      ['Visits and repairs','Leaks, blocked drains, toilets and water heaters. The plumber gives a fixed price before starting.','A visit is 85 dollars and includes the first half hour of work.']]},
  {key:'electrical',group:'Home repairs',label:'Electrical',detail:'Books electricians. Puts safety first if there is danger.',name:'Priya',voice:'aoede',role:'Electrical booking agent',
    goal:'Make sure the caller is safe, find out what they need and where, and book a visit.',tone:'Clear, calm and careful.',
    rules:[electricDanger,arrival,quote,noRepairs,'Never tell a caller that something electrical is safe to use.'],
    mode:'appointment',services:[['Fault finding',120],['Socket or light installation',120],['Safety inspection',180],['Fuse box visit',120]],hours:trade,capacity:2,interval:60,noticeHours:2,
    details:[['Address of the job',true],['What is wrong or needed',true]],
    business:'Brightfox Electrical',greeting:'How can we help?',facts:[
      ['About Brightfox Electrical','Licensed electricians covering Fernbridge and nearby towns, for homes and small businesses.','','Do you give certificates? Yes, after every inspection. Can you fit parts I bought myself? Yes, if they meet the safety standard.'],
      ['Visits and inspections','Fault finding, sockets, lights, fuse boxes and safety inspections.','A visit is 95 dollars and includes the first hour. A full safety inspection is 180 dollars.']]},
  {key:'hvac',group:'Home repairs',label:'Heating and cooling',detail:'Books repairs and services. Handles gas warnings first.',name:'Owen',voice:'puck',role:'Heating and cooling booking agent',
    goal:'Make sure the caller is safe, find out what system they have and what it is doing, and book a visit.',tone:'Friendly, steady and practical.',
    rules:[gasDanger,electricDanger,arrival,quote,noRepairs,'If someone in the home is very young, elderly or unwell and has no heating or cooling, offer the soonest visit you can find.'],
    mode:'appointment',services:[['Heating repair',120],['Air conditioning repair',120],['Yearly service',90],['New system quote',60]],hours:trade,capacity:2,interval:60,noticeHours:2,
    details:[['Address of the job',true],['What the system is doing',true],['Make or age of the system',false]],
    business:'Hearthwell Heating and Air',greeting:'Is it heating or cooling you need help with?',facts:[
      ['About Hearthwell Heating and Air','Heating and air conditioning engineers covering Fernbridge and the valley. They repair every major make.','','How often should I have a service? Once a year. Do you offer payment plans? Yes, on new systems.'],
      ['Repairs, services and quotes','Heating and air conditioning repairs, yearly services and free quotes for new systems.','A repair visit is 99 dollars. A yearly service is 129 dollars. Quotes for new systems are free.']]},
  {key:'handyman',group:'Home repairs',label:'Handyman',detail:'Books small jobs and lists what needs doing.',name:'Leo',voice:'charon',role:'Handyman booking agent',
    goal:'Get a clear list of the jobs, choose the visit length that fits, and book it.',tone:'Cheerful, helpful and down to earth.',
    rules:[arrival,quote,'Offer a short visit for one or two small jobs, and a half day for a longer list.','Do not book gas, mains electrical, roofing or structural work. Say a licensed specialist is needed.',electricDanger,gasDanger],
    mode:'appointment',services:[['Short visit',120],['Half day',240]],hours:trade,capacity:1,interval:60,noticeHours:12,
    details:[['Address of the job',true],['List of jobs',true]],
    business:'Oakpeg Handyman',greeting:'What needs fixing or putting up?',facts:[
      ['About Oakpeg Handyman','One friendly handyman with a very full van, working around Fernbridge.','','Do you bring the materials? Yes, just say what you need. Do you build flat-pack furniture? Yes, all the time.'],
      ['Visits','Shelves, pictures, doors, furniture, small repairs and odd jobs.','A short visit is 110 dollars and a half day is 200 dollars, plus materials.']]},
  {key:'property',group:'Property',label:'Property',detail:'Answers questions about homes and books viewings.',name:'Nina',voice:'kore',role:'Property viewing agent',
    goal:'Find out what the caller is looking for, answer questions about the listed homes, and book a viewing.',tone:'Warm, polished and helpful.',
    rules:['Only describe homes that are listed in the business information. If none fits, offer to pass the caller to a person.','Treat every caller the same. Never ask about or comment on race, religion, nationality, disability, family or children, and never describe who a home or area would suit.','Do not give legal, mortgage or tax advice, and never say an offer or application has been accepted.','For repairs in a rented home, take the details and pass the caller to a person.'],
    mode:'appointment',services:[['Property viewing',30],['Home valuation',60]],hours:week(null,span('09:00','18:00'),span('10:00','15:00')),capacity:2,noticeHours:4,
    details:[['Property they want to see, or the address to value',true],['Buying, renting or selling',true]],
    business:'Larkfield Homes',greeting:'Are you looking to buy, rent or sell?',facts:[
      ['About Larkfield Homes','An independent agency on Market Square in Fernbridge, selling and letting homes since 1998. Valuations are free.','','What do I need to rent? Photo ID, proof of income and a reference.'],
      ['12 Willow Court','A bright two-bedroom apartment on the second floor, with a balcony, a lift and one parking space. To rent. Available now. Pets are considered.','1,850 dollars a month, with a deposit of one month.'],
      ['4 Orchard Row','A three-bedroom house with a sunny garden and a garage, a ten-minute walk from the station. For sale.','425,000 dollars.']]},
  {key:'restaurant',group:'Food, stays and tours',label:'Restaurant',detail:'Books tables and answers menu questions.',name:'Theo',voice:'puck',role:'Restaurant host',
    goal:'Book a table, and answer questions about the menu, opening hours and location.',tone:'Welcoming, lively and quick.',
    rules:['Each booking is one table for up to six people. For larger groups, take a request instead.','Never promise that a dish is safe for someone with an allergy. Note the allergy, and say the kitchen will talk to them before they order.','You do not take food orders by phone.'],
    mode:'appointment',services:[['Table',90]],hours:week(span('12:00','21:00'),span('12:00','22:00'),span('12:00','23:00')),capacity:10,interval:30,noticeHours:1,horizonDays:60,
    details:[['Number of guests',true],['Allergies or special occasion',false]],
    business:'The Saffron Kite',greeting:'Would you like to book a table?',facts:[
      ['About The Saffron Kite','A relaxed neighbourhood restaurant on Canal Street, serving food inspired by the spice routes. There is outdoor seating in summer. The kitchen closes thirty minutes before the restaurant.','','Is there parking? In the public lot across the road. Are dogs welcome? On the terrace. Do you have a children\'s menu? Yes.'],
      ['Menu','Small plates, grilled fish and lamb, and a full vegetarian and vegan menu. The house special is slow-cooked saffron lamb.','Main dishes are 18 to 32 dollars. The three-course set lunch is 26 dollars.']]},
  {key:'hotel',group:'Food, stays and tours',label:'Hotel',detail:'Takes stay requests for you to confirm.',name:'Isla',voice:'joanna',role:'Hotel reservations agent',
    goal:'Answer questions about the hotel, and take a request for a stay that the team will confirm.',tone:'Gracious, calm and attentive.',
    rules:['Never say a room is available, held or confirmed. The hotel confirms after checking.','If the caller is staying at the hotel now and needs something, pass them to a person.','If anyone asks about a guest, say you cannot share whether a particular person is staying or their room number. Do not transfer the call for this unless they ask for a person.'],
    mode:'request',services:[['Standard room',1440],['Family room',1440],['Suite',1440]],hours:week(span('00:00','23:59'),span('00:00','23:59'),span('00:00','23:59')),horizonDays:365,
    details:[['Arrival date',true],['Number of nights',true],['Number of guests',true],['Special requests',false]],
    business:'Tidewren Hotel',greeting:'Are you planning a stay with us?',facts:[
      ['About Tidewren Hotel','A quiet hotel with 24 rooms, two minutes from the beach. Breakfast is included. Check-in is from three in the afternoon and check-out is by eleven.','','Is there parking? Yes, free for guests. Are pets allowed? Small dogs, for 15 dollars a night. Is there a pool? No, but the beach is two minutes away.'],
      ['Rooms','Standard rooms sleep two, family rooms sleep four, and suites have a sea view and a balcony. Stays can be cancelled free of charge up to two days before arrival.','Standard rooms start at 140 dollars a night, family rooms at 190 and suites at 260.']]},
  {key:'tours',group:'Food, stays and tours',label:'Tours',detail:'Explains trips and takes group requests to confirm.',name:'Finn',voice:'aoede',role:'Tour booking agent',
    goal:'Help the caller choose a trip, and take a request that the team will confirm.',tone:'Enthusiastic, clear and friendly.',
    rules:['Never say a date is available or a place is held. The team confirms after checking.','Say what is included, how long the trip is and how hard it is before taking a request.','Do not say a trip is safe or suitable for a medical condition or pregnancy. Pass those questions to a person.','Do not give advice about visas or travel insurance.'],
    mode:'request',services:[['Half-day tour',240],['Full-day tour',480],['Private group tour',480]],hours:week(span('08:00','18:00'),span('08:00','18:00'),span('08:00','18:00')),noticeHours:24,horizonDays:365,
    details:[['Date they would like',true],['Number of people, and ages of any children',true],['Where they are staying or need pick-up',false]],
    business:'Wanderfinch Tours',greeting:'Are you thinking about a trip with us?',facts:[
      ['About Wanderfinch Tours','Small-group tours from Harbor Pier with local guides. Groups have at most ten people. Trips go ahead in light rain.','','What if the weather is bad? You can move your trip or have a full refund. What should I bring? Comfortable shoes, water and a jacket.'],
      ['Half-day kayak tour','Four hours exploring the sea caves, with all equipment and a snack. Easy to moderate. From age ten.','75 dollars for each person.'],
      ['Full-day island tour','Eight hours by boat to two islands, with lunch and snorkelling. Easy. All ages.','140 dollars for adults and 90 for children under twelve.']]},
];

const fact=([name,summary,price='',faqs='']:Fact,index:number):AgentProduct=>({id:`sample-${index+1}`,name,summary,price,benefits:'',faqs,objections:''});
function build(setup:Setup):AgentTemplate{
  const bookings:BookingSettings={...noBookings,mode:setup.mode,hours:setup.hours,capacity:setup.capacity??1,interval:setup.interval??30,noticeHours:setup.noticeHours??2,horizonDays:setup.horizonDays??60,
    services:setup.services.map(([name,minutes],index)=>({id:`service-${index+1}`,name,minutes})),details:setup.details.map(([label,required],index)=>({id:`detail-${index+1}`,label,required}))};
  const config:AgentConfig={name:setup.name,business:'',role:setup.role,goal:setup.goal,tone:setup.tone,greeting:setup.greeting,rules:setup.rules.join('\n'),voice:setup.voice,products:[],lessons:[],bookings};
  return {key:setup.key,group:setup.group,label:setup.label,detail:setup.detail,config,
    sample:{...config,business:setup.business,products:setup.facts.map(fact),bookings:{...bookings,timezone:'America/New_York'}}};
}
export const allTemplates:AgentTemplate[]=[...agentTemplates.map(item=>({...item,group:'General' as const})),...setups.map(build)];
// Hours that came with a setup are only a starting point until they are edited.
export const isStarterBookings=(settings:BookingSettings):boolean=>allTemplates.some(({config:{bookings}})=>JSON.stringify([bookings.services,bookings.hours])===JSON.stringify([settings.services,settings.hours]));
