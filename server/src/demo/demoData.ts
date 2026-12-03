/**
 * Synthetic demo dataset: fictional people, fictional addresses in a
 * fictional city ("Navapur"), and generated illustrations instead of photos.
 * Nothing here describes a real person or place.
 *
 * Coverage (checked by tests/integration/demo.test.ts): all 7 categories,
 * all 6 departments, all 4 statuses, spread over the last 60 days.
 */
import type { ComplaintCategory, ComplaintStatus, Department } from '../constants/complaints.js';

/** Reserved `.example` domain (RFC 2606): these addresses can never receive mail. */
export const DEMO_EMAIL_DOMAIN = 'demo.civictrack.example';

/** Residents who "filed" the seeded complaints. They can't log in (random passwords). */
export const DEMO_RESIDENTS = [
  { key: 'meera', name: 'Meera Iyer' },
  { key: 'arjun', name: 'Arjun Patnaik' },
  { key: 'farah', name: 'Farah Siddiqui' },
  { key: 'kabir', name: 'Kabir Das' },
] as const;

/** The municipal "staff" account that moves seeded complaints through the lifecycle. */
export const DEMO_STAFF = { key: 'municipal-team', name: 'Navapur Municipal Desk' } as const;

export type DemoOwner = (typeof DEMO_RESIDENTS)[number]['key'] | 'demo-citizen';

export interface DemoComplaint {
  owner: DemoOwner;
  daysAgo: number;
  category: ComplaintCategory;
  title: string;
  description: string;
  address: string;
  locationDetails?: string;
  photo: boolean;
  status: ComplaintStatus;
  department?: Department;
  /** Shown to the citizen; required for rejections. */
  remarks?: string;
  /** Days from submission to resolution (resolved only). */
  resolveAfterDays?: number;
}

export const DEMO_COMPLAINTS: DemoComplaint[] = [
  {
    owner: 'demo-citizen',
    daysAgo: 58,
    category: 'pothole',
    title: 'Deep pothole outside Lakeview bus stop',
    description:
      'A pothole about half a metre wide has opened right where buses pull in. Two-wheelers swerve into traffic to avoid it.',
    address: 'Lakeview Road, near Bus Stop 14, Ward 6',
    photo: true,
    status: 'resolved',
    department: 'roads_infrastructure',
    remarks: 'Patched and resurfaced by the road maintenance crew.',
    resolveAfterDays: 4,
  },
  {
    owner: 'meera',
    daysAgo: 56,
    category: 'garbage',
    title: 'Overflowing community bin at Gandhi Market',
    description:
      'The large bin at the market entrance has not been emptied for four days. Waste is spilling onto the footpath and attracting stray animals.',
    address: 'Gandhi Market, East Gate, Ward 2',
    photo: true,
    status: 'resolved',
    department: 'sanitation',
    remarks: 'Bin cleared and the pickup schedule increased to daily.',
    resolveAfterDays: 2,
  },
  {
    owner: 'arjun',
    daysAgo: 56,
    category: 'streetlight',
    title: 'Three streetlights out on Station Road',
    description:
      'The stretch between the railway crossing and the post office has been dark for a week. It feels unsafe to walk there after 7 pm.',
    address: 'Station Road, between Level Crossing 3 and Post Office, Ward 9',
    photo: true,
    status: 'resolved',
    department: 'electrical',
    remarks: 'Faulty lamps and one damaged cable replaced.',
    resolveAfterDays: 6,
  },
  {
    owner: 'farah',
    daysAgo: 53,
    category: 'water_leakage',
    title: 'Main water line leaking near Riverside School',
    description:
      'Clean water has been gushing from a joint in the pipeline since the morning. The road is flooded and the school gate is hard to reach.',
    address: 'Riverside Lane, opposite Riverside Public School, Ward 4',
    photo: true,
    status: 'resolved',
    department: 'water_supply',
    remarks: 'Pipe joint replaced and supply restored the same evening.',
    resolveAfterDays: 1,
  },
  {
    owner: 'kabir',
    daysAgo: 49,
    category: 'drainage',
    title: 'Storm drain blocked with leaves and plastic',
    description:
      'Every time it rains the drain at the corner backs up and the whole junction floods ankle-deep within minutes.',
    address: 'Temple Street and 2nd Cross junction, Ward 7',
    photo: true,
    status: 'resolved',
    department: 'drainage',
    remarks: 'Drain desilted and a mesh guard fitted.',
    resolveAfterDays: 5,
  },
  {
    owner: 'meera',
    daysAgo: 48,
    category: 'road_damage',
    title: 'Cracked road surface after pipeline work',
    description:
      'The trench dug for the new pipeline was filled badly. The surface has cracked and is breaking apart into loose chunks.',
    address: 'Sector 4 Main Road, near Community Hall, Ward 3',
    photo: true,
    status: 'resolved',
    department: 'roads_infrastructure',
    remarks: 'Trench re-compacted and a new asphalt layer laid.',
    resolveAfterDays: 9,
  },
  {
    owner: 'demo-citizen',
    daysAgo: 44,
    category: 'other',
    title: 'Fallen branch blocking park walkway',
    description:
      'A large branch came down in last night\u2019s storm and is lying across the walking path and the benches in Lotus Park.',
    address: 'Lotus Park, north entrance, Ward 5',
    photo: true,
    status: 'resolved',
    department: 'general_administration',
    remarks: 'Branch removed by the horticulture team; the tree was inspected.',
    resolveAfterDays: 2,
  },
  {
    owner: 'arjun',
    daysAgo: 41,
    category: 'garbage',
    title: 'Construction debris dumped on empty plot',
    description:
      'Someone has been dumping broken tiles and cement bags on the empty plot next to the playground for the past week.',
    address: 'Plot 22, Green Avenue, Ward 8',
    photo: false,
    status: 'rejected',
    department: 'sanitation',
    remarks:
      'This plot is private land. The owner has been sent a notice to clear it; please contact the ward office for follow-up.',
  },
  {
    owner: 'farah',
    daysAgo: 41,
    category: 'pothole',
    title: 'Pothole reported twice at Lakeview bus stop',
    description:
      'There is a big pothole at the Lakeview bus stop that is dangerous for scooters, please fix it soon.',
    address: 'Lakeview Road, Bus Stop 14, Ward 6',
    photo: false,
    status: 'rejected',
    remarks: 'Duplicate of an earlier report for the same spot, which has already been repaired.',
  },
  {
    owner: 'kabir',
    daysAgo: 37,
    category: 'streetlight',
    title: 'Streetlight flickering outside the clinic',
    description:
      'The light in front of the health clinic flickers all night. Patients coming in late have trouble seeing the steps.',
    address: 'Health Centre Road, Ward 1',
    photo: true,
    status: 'resolved',
    department: 'electrical',
    remarks: 'Ballast replaced; the light is stable now.',
    resolveAfterDays: 3,
  },
  {
    owner: 'meera',
    daysAgo: 34,
    category: 'water_leakage',
    title: 'Leaking public tap wasting water all day',
    description:
      'The public tap near the bus depot does not close properly and water runs continuously into the drain.',
    address: 'Bus Depot Road, near Gate 2, Ward 9',
    photo: false,
    status: 'resolved',
    department: 'water_supply',
    remarks: 'Tap valve replaced.',
    resolveAfterDays: 2,
  },
  {
    owner: 'demo-citizen',
    daysAgo: 33,
    category: 'drainage',
    title: 'Open drain cover missing on College Road',
    description:
      'A drain cover is missing on the footpath outside the college. It is a real hazard at night and for children walking to school.',
    address: 'College Road, outside Government College, Ward 2',
    photo: true,
    status: 'in_progress',
    department: 'drainage',
    remarks: 'Temporary barricade placed. A new cover has been ordered.',
  },
  {
    owner: 'arjun',
    daysAgo: 29,
    category: 'road_damage',
    title: 'Speed breaker broken and sharp edges exposed',
    description:
      'The speed breaker near the hospital entrance has broken apart and the exposed edges are damaging tyres.',
    address: 'Hospital Road, near Main Entrance, Ward 1',
    photo: true,
    status: 'in_progress',
    department: 'roads_infrastructure',
    remarks: 'Crew scheduled for this weekend.',
  },
  {
    owner: 'farah',
    daysAgo: 27,
    category: 'garbage',
    title: 'Garbage not collected in Block C for a week',
    description:
      'Door-to-door collection has not come to Block C since last Monday. Residents have started leaving bags at the corner.',
    address: 'Block C, Sunrise Colony, Ward 5',
    photo: true,
    status: 'in_progress',
    department: 'sanitation',
    remarks: 'Collection vehicle reassigned; pickups resume tomorrow.',
  },
  {
    owner: 'kabir',
    daysAgo: 25,
    category: 'other',
    title: 'Broken railing on the canal footbridge',
    description:
      'Part of the railing on the small footbridge over the canal is missing. Children cross here every day.',
    address: 'Canal Footbridge, behind Shiv Temple, Ward 7',
    photo: true,
    status: 'in_progress',
    department: 'general_administration',
  },
  {
    owner: 'meera',
    daysAgo: 22,
    category: 'streetlight',
    title: 'New streetlight pole installed but never switched on',
    description:
      'A new pole went up at the end of Rose Lane a month ago, but the light has never worked.',
    address: 'Rose Lane, last house, Ward 4',
    photo: false,
    status: 'in_progress',
    department: 'electrical',
  },
  {
    owner: 'demo-citizen',
    daysAgo: 19,
    category: 'pothole',
    title: 'Cluster of potholes near the flyover ramp',
    description:
      'Several potholes have formed at the bottom of the flyover ramp where heavy trucks brake. Traffic slows to a crawl.',
    address: 'Flyover Ramp, Ring Road South, Ward 8',
    photo: true,
    status: 'pending',
    department: 'roads_infrastructure',
  },
  {
    owner: 'arjun',
    daysAgo: 17,
    category: 'water_leakage',
    title: 'Water seeping up through the road surface',
    description:
      'There is a wet patch in the middle of the road that never dries, even on sunny days. It looks like an underground leak.',
    address: 'Nehru Street, near House 48, Ward 3',
    photo: true,
    status: 'pending',
    department: 'water_supply',
  },
  {
    owner: 'farah',
    daysAgo: 17,
    category: 'drainage',
    title: 'Drain overflowing into houses after rain',
    description:
      'The drain along our lane overflowed into three ground-floor homes during yesterday\u2019s rain.',
    address: 'Lane 5, Old Town, Ward 6',
    locationDetails: 'Third house from the water tank',
    photo: true,
    status: 'pending',
  },
  {
    owner: 'kabir',
    daysAgo: 12,
    category: 'garbage',
    title: 'Burning garbage behind the shopping complex',
    description:
      'Waste is being burnt behind the shopping complex most evenings. The smoke drifts into the nearby flats.',
    address: 'City Centre Complex, rear service lane, Ward 2',
    photo: false,
    status: 'pending',
  },
  {
    owner: 'demo-citizen',
    daysAgo: 9,
    category: 'streetlight',
    title: 'Dark stretch near the girls\u2019 hostel',
    description:
      'Two lights on the road to the girls\u2019 hostel are out, leaving a long dark stretch on the walk back from the bus stop.',
    address: 'University Road, near Girls\u2019 Hostel, Ward 9',
    photo: true,
    status: 'pending',
  },
  {
    owner: 'meera',
    daysAgo: 6,
    category: 'road_damage',
    title: 'Road edge collapsing into the drain',
    description:
      'The edge of the road has started crumbling into the open drain beside it. A car wheel nearly slipped in yesterday.',
    address: 'Canal Road, near Petrol Pump, Ward 7',
    photo: true,
    status: 'pending',
    department: 'roads_infrastructure',
  },
  {
    owner: 'arjun',
    daysAgo: 6,
    category: 'other',
    title: 'Stray cattle blocking the market road',
    description:
      'A herd of cattle settles in the middle of the market road every afternoon and traffic backs up for a long way.',
    address: 'Market Road, Ward 2',
    photo: false,
    status: 'pending',
  },
  {
    owner: 'farah',
    daysAgo: 6,
    category: 'pothole',
    title: 'Pothole filled with water outside the library',
    description:
      'A wide pothole outside the public library fills with water and splashes pedestrians whenever a vehicle passes.',
    address: 'Library Road, Ward 4',
    photo: true,
    status: 'pending',
  },
  {
    owner: 'demo-citizen',
    daysAgo: 2,
    category: 'water_leakage',
    title: 'Water tanker spilling at the distribution point',
    description:
      'The tanker valve at the colony distribution point leaks heavily and the area around it has turned to mud.',
    address: 'Sunrise Colony water point, Ward 5',
    photo: false,
    status: 'pending',
  },
];
