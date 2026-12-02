import {
  CircleEllipsis,
  Construction,
  Droplets,
  Lightbulb,
  Route,
  Trash2,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import type { ComplaintCategory } from '@/types/complaint';

/**
 * One icon and colour per category, used everywhere a category appears
 * (picker, lists, detail page) so users learn them once.
 */
export const CATEGORY_META: Record<
  ComplaintCategory,
  { icon: LucideIcon; tint: string; hint: string }
> = {
  pothole: {
    icon: Construction,
    tint: 'bg-amber-50 text-amber-700 ring-amber-200/70',
    hint: 'Holes or craters in the road',
  },
  road_damage: {
    icon: Route,
    tint: 'bg-orange-50 text-orange-700 ring-orange-200/70',
    hint: 'Cracks, broken surfaces, missing signs',
  },
  garbage: {
    icon: Trash2,
    tint: 'bg-lime-50 text-lime-700 ring-lime-200/70',
    hint: 'Overflowing bins, missed pickups, dumping',
  },
  streetlight: {
    icon: Lightbulb,
    tint: 'bg-yellow-50 text-yellow-700 ring-yellow-200/70',
    hint: 'Lights out, flickering or damaged',
  },
  water_leakage: {
    icon: Droplets,
    tint: 'bg-sky-50 text-sky-700 ring-sky-200/70',
    hint: 'Burst pipes, leaking mains or taps',
  },
  drainage: {
    icon: Waves,
    tint: 'bg-cyan-50 text-cyan-700 ring-cyan-200/70',
    hint: 'Blocked drains, flooding, open manholes',
  },
  other: {
    icon: CircleEllipsis,
    tint: 'bg-slate-100 text-slate-600 ring-slate-200',
    hint: 'Anything else in public spaces',
  },
};
