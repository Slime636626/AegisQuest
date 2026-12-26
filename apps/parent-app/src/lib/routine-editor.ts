import type {
  AppCategory,
  HolidayMatchRule,
  Routine,
  RoutineAction,
  RoutineCondition,
} from './guard-logic';

export interface RoutineDraft {
  isNew: boolean;
  routineId: string;
  name: string;
  icon: string;
  enabled: boolean;
  priority: number;
  selectedDays: number[]; // 1..7 (Mon..Sun)
  timeEnabled: boolean;
  timeStart: string;
  timeEnd: string;
  publicHolidayRule: HolidayMatchRule;
  schoolHolidayRule: HolidayMatchRule;
  locationEnabled: boolean;
  zoneName: string;
  triggerOnEnter: boolean;
  questsEnabled: boolean;
  minCompletedQuests: number;
  minCoins: number;
  categoryMode: 'NONE' | 'BLOCK' | 'ALLOW_ONLY';
  targetCategories: AppCategory[];
  overrideCategory: AppCategory;
  overrideCategoryEnabled: boolean;
  overrideCategoryMinutes: number;
  safeWebEnabled: boolean;
  blockedWebServices: string[];
  bonusMinutes: number;
  bonusCoins: number;
}

export function createEmptyRoutineDraft(): RoutineDraft {
  return {
    isNew: true,
    routineId: `rt-${Date.now()}`,
    name: '',
    icon: '⏰',
    enabled: true,
    priority: 75,
    selectedDays: [1, 2, 3, 4, 5],
    timeEnabled: true,
    timeStart: '08:00',
    timeEnd: '14:00',
    publicHolidayRule: 'IGNORE',
    schoolHolidayRule: 'IGNORE',
    locationEnabled: false,
    zoneName: 'Škola',
    triggerOnEnter: true,
    questsEnabled: false,
    minCompletedQuests: 1,
    minCoins: 0,
    categoryMode: 'NONE',
    targetCategories: [],
    overrideCategory: 'VIDEO_GAMES',
    overrideCategoryEnabled: false,
    overrideCategoryMinutes: 60,
    safeWebEnabled: true,
    blockedWebServices: [],
    bonusMinutes: 0,
    bonusCoins: 0,
  };
}

export function routineToDraft(routine: Routine, isNew = false): RoutineDraft {
  const draft = createEmptyRoutineDraft();
  draft.isNew = isNew;
  draft.routineId = isNew ? `rt-${Date.now()}` : routine.routineId;
  draft.name = routine.name;
  draft.icon = routine.icon || '⏰';
  draft.enabled = routine.enabled;
  draft.priority = routine.priority ?? 75;

  const daysCond = routine.conditions.find((c) => c.type === 'DAYS_OF_WEEK');
  draft.selectedDays =
    daysCond && daysCond.type === 'DAYS_OF_WEEK' && daysCond.days.length > 0
      ? [...daysCond.days].sort((a, b) => a - b)
      : [1, 2, 3, 4, 5, 6, 7];

  const timeCond = routine.conditions.find((c) => c.type === 'TIME_WINDOW');
  if (timeCond && timeCond.type === 'TIME_WINDOW') {
    draft.timeEnabled = true;
    draft.timeStart = timeCond.start;
    draft.timeEnd = timeCond.end;
  } else {
    draft.timeEnabled = false;
  }

  const calCond = routine.conditions.find((c) => c.type === 'CALENDAR_DAY');
  if (calCond && calCond.type === 'CALENDAR_DAY') {
    draft.publicHolidayRule = calCond.publicHolidayRule;
    draft.schoolHolidayRule = calCond.schoolHolidayRule;
  }

  const locCond = routine.conditions.find((c) => c.type === 'LOCATION_GEOFENCE');
  if (locCond && locCond.type === 'LOCATION_GEOFENCE') {
    draft.locationEnabled = true;
    draft.zoneName = locCond.zoneName;
    draft.triggerOnEnter = locCond.triggerOnEnter !== false;
  }

  const questCond = routine.conditions.find((c) => c.type === 'QUEST_OR_REWARD');
  if (questCond && questCond.type === 'QUEST_OR_REWARD') {
    draft.questsEnabled = true;
    draft.minCompletedQuests = questCond.minCompletedQuests ?? 1;
    draft.minCoins = questCond.minCoins ?? 0;
  }

  for (const act of routine.actions) {
    if (act.type === 'BLOCK_CATEGORIES') {
      draft.categoryMode = 'BLOCK';
      draft.targetCategories = [...act.categories];
    } else if (act.type === 'ALLOW_ONLY_CATEGORIES') {
      draft.categoryMode = 'ALLOW_ONLY';
      draft.targetCategories = [...act.categories];
    } else if (act.type === 'OVERRIDE_CATEGORY_LIMIT' || act.type === 'OVERRIDE_APP_LIMIT') {
      draft.overrideCategoryEnabled = true;
      draft.overrideCategory = act.category;
      draft.overrideCategoryMinutes = act.dailyLimitMinutes;
    } else if (act.type === 'ENABLE_SAFE_WEB') {
      draft.safeWebEnabled = act.enabled;
    } else if (act.type === 'GRANT_REWARD') {
      draft.bonusMinutes = act.minutes ?? 0;
      draft.bonusCoins = act.coins ?? 0;
    }
  }

  return draft;
}

export function draftToRoutine(draft: RoutineDraft): Routine {
  const conditions: RoutineCondition[] = [];

  if (draft.selectedDays.length > 0) {
    conditions.push({
      type: 'DAYS_OF_WEEK',
      days: [...new Set(draft.selectedDays)].filter((d) => d >= 1 && d <= 7).sort((a, b) => a - b),
    });
  }

  if (draft.timeEnabled && draft.timeStart && draft.timeEnd) {
    conditions.push({
      type: 'TIME_WINDOW',
      start: draft.timeStart,
      end: draft.timeEnd,
    });
  }

  if (draft.publicHolidayRule !== 'IGNORE' || draft.schoolHolidayRule !== 'IGNORE') {
    conditions.push({
      type: 'CALENDAR_DAY',
      publicHolidayRule: draft.publicHolidayRule,
      schoolHolidayRule: draft.schoolHolidayRule,
    });
  }

  if (draft.locationEnabled && draft.zoneName.trim()) {
    conditions.push({
      type: 'LOCATION_GEOFENCE',
      zoneName: draft.zoneName.trim(),
      triggerOnEnter: draft.triggerOnEnter,
    });
  }

  if (draft.questsEnabled) {
    conditions.push({
      type: 'QUEST_OR_REWARD',
      label: `Min. ${draft.minCompletedQuests} úloh / ${draft.minCoins} mincí`,
      minCompletedQuests: Math.max(0, draft.minCompletedQuests),
      minCoins: Math.max(0, draft.minCoins),
    });
  }

  const actions: RoutineAction[] = [];

  if (draft.categoryMode === 'BLOCK' && draft.targetCategories.length > 0) {
    actions.push({ type: 'BLOCK_CATEGORIES', categories: [...draft.targetCategories] });
  } else if (draft.categoryMode === 'ALLOW_ONLY' && draft.targetCategories.length > 0) {
    actions.push({ type: 'ALLOW_ONLY_CATEGORIES', categories: [...draft.targetCategories] });
  }

  if (draft.overrideCategoryEnabled) {
    actions.push({
      type: 'OVERRIDE_CATEGORY_LIMIT',
      category: draft.overrideCategory,
      dailyLimitMinutes: draft.overrideCategoryMinutes,
    });
  }

  actions.push({ type: 'ENABLE_SAFE_WEB', enabled: draft.safeWebEnabled });

  if (draft.bonusMinutes > 0 || draft.bonusCoins > 0) {
    actions.push({
      type: 'GRANT_REWARD',
      minutes: Math.max(0, draft.bonusMinutes),
      coins: Math.max(0, draft.bonusCoins),
    });
  }

  return {
    routineId: draft.routineId,
    name: draft.name.trim() || 'Rutina',
    icon: draft.icon.trim() || '⏰',
    enabled: draft.enabled,
    priority: draft.priority,
    conditions,
    actions,
    updatedAt: new Date().toISOString(),
  };
}
