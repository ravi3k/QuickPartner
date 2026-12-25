import type {
  BookingRecord,
  MatchCandidate,
  MatchingWeights,
  ProfessionalProfile,
  ServiceItem,
} from '../src/types/homesathi.ts';

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function calculateDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

const ACTIVE_OCCUPYING_STATUSES = new Set([
  'ASSIGNED',
  'PROFESSIONAL_ON_THE_WAY',
  'ARRIVED',
  'IN_PROGRESS',
]);

export function hasBookingOverlap(
  proId: string,
  targetStartIso: string,
  targetEndIso: string,
  allBookings: BookingRecord[],
  ignoreBookingId?: string,
): boolean {
  const targetStart = new Date(targetStartIso).getTime();
  const targetEnd = new Date(targetEndIso).getTime();
  return allBookings.some((b) => {
    if (b.id === ignoreBookingId) return false;
    if (b.assignedProfessionalId !== proId) return false;
    if (!ACTIVE_OCCUPYING_STATUSES.has(b.status)) return false;
    const bStart = new Date(b.estimatedStartIso).getTime();
    const bEnd = new Date(b.estimatedEndIso).getTime();
    // Require 10-minute travel buffer between consecutive jobs
    const bufferMs = 10 * 60 * 1000;
    return targetStart < bEnd + bufferMs && targetEnd + bufferMs > bStart;
  });
}

export function rankProfessionalsForBooking(
  params: {
    lat: number;
    lng: number;
    requiredSkillSlugs: string[];
    estimatedStartIso: string;
    estimatedEndIso: string;
    preferredProIds?: string[];
    ignoreBookingId?: string;
    bookingType: 'INSTANT' | 'SCHEDULED' | 'RECURRING';
  },
  professionals: ProfessionalProfile[],
  allBookings: BookingRecord[],
  weights: MatchingWeights,
): MatchCandidate[] {
  const required = Array.from(new Set(params.requiredSkillSlugs));
  const preferredSet = new Set(params.preferredProIds ?? []);

  return professionals
    .map((pro) => {
      const distanceKm = calculateDistanceKm(params.lat, params.lng, pro.currentLat, pro.currentLng);
      const etaMinutes = Math.max(8, Math.round(distanceKm * 5.2 + 6));
      const matchedSkills = required.filter((slug) => pro.skills.includes(slug));
      const skillMatchRatio = required.length === 0 ? 1 : matchedSkills.length / required.length;
      const overlap = hasBookingOverlap(
        pro.id,
        params.estimatedStartIso,
        params.estimatedEndIso,
        allBookings,
        params.ignoreBookingId,
      );

      let ineligibilityReason: string | null = null;
      if (pro.kycStatus !== 'APPROVED' || !pro.backgroundVerified) {
        ineligibilityReason = 'KYC / background verification pending';
      } else if (skillMatchRatio < 1) {
        ineligibilityReason = 'Missing required service skill';
      } else if (params.bookingType === 'INSTANT' && !pro.isOnline) {
        ineligibilityReason = 'Currently offline';
      } else if (overlap) {
        ineligibilityReason = 'Overlapping assigned job';
      }

      const activeJobs = allBookings.filter(
        (b) =>
          b.assignedProfessionalId === pro.id &&
          ACTIVE_OCCUPYING_STATUSES.has(b.status) &&
          b.id !== params.ignoreBookingId,
      ).length;

      const availabilityPart = pro.isOnline ? weights.availability : weights.availability * 0.25;
      const distanceFactor = Math.max(0, 1 - distanceKm / 12);
      const distancePart = distanceFactor * weights.distance;
      const skillsPart = skillMatchRatio * weights.skills;
      const ratingPart = (Math.min(5, Math.max(0, pro.rating || 4.0)) / 5) * weights.rating;
      const workloadFactor = Math.max(0, 1 - activeJobs / 4);
      const workloadPart = workloadFactor * weights.workload;
      const completionPart = (Math.min(100, Math.max(0, pro.completionRate)) / 100) * weights.completionRate;
      const preferenceBonus = preferredSet.has(pro.id) ? weights.preferenceBonus : 0;

      const rawScore =
        availabilityPart + distancePart + skillsPart + ratingPart + workloadPart + completionPart + preferenceBonus;

      return {
        professionalId: pro.id,
        fullName: pro.fullName,
        locality: pro.locality,
        photoUrl: pro.photoUrl,
        initials: pro.initials,
        rating: pro.rating,
        distanceKm,
        etaMinutes,
        skillMatchRatio,
        activeJobCount: activeJobs,
        completionRate: pro.completionRate,
        hasOverlapConflict: overlap,
        isEligible: ineligibilityReason === null,
        ineligibilityReason,
        score: Math.round(rawScore * 10) / 10,
        scoreBreakdown: {
          availability: Math.round(availabilityPart * 10) / 10,
          distance: Math.round(distancePart * 10) / 10,
          skills: Math.round(skillsPart * 10) / 10,
          rating: Math.round(ratingPart * 10) / 10,
          workload: Math.round(workloadPart * 10) / 10,
          completionRate: Math.round(completionPart * 10) / 10,
          preferenceBonus: Math.round(preferenceBonus * 10) / 10,
        },
      };
    })
    .sort((a, b) => {
      if (a.isEligible !== b.isEligible) return a.isEligible ? -1 : 1;
      return b.score - a.score;
    });
}

export function extractRequiredSkillsForItems(
  serviceIds: string[],
  services: ServiceItem[],
): string[] {
  const map = new Map(services.map((s) => [s.id, s]));
  const skills = new Set<string>();
  for (const sid of serviceIds) {
    const srv = map.get(sid);
    if (srv) {
      srv.requiredSkills.forEach((sk) => skills.add(sk));
    }
  }
  return Array.from(skills);
}
