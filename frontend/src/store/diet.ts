import { defineStore } from "pinia";
import { ref } from "vue";
import type { DailyRecipe } from "@/api/recipe";
import type { DietRecord, RecordSummary } from "@/api/record";
import type { Food } from "@/api/food";
import { foodApi } from "@/api/food";

/** 食物信息拉取失败时的占位对象 */
const UNKNOWN_FOOD: Food = {
  id: 0,
  name: "未知食物",
  category: "",
  source: 0,
  energyKcal: 0,
  proteinG: 0,
  fatG: 0,
  carboG: 0,
  sodiumMg: 0,
  potassiumMg: 0,
};

export const useDietStore = defineStore("diet", () => {
  const todayRecipe = ref<DailyRecipe | null>(null);
  const todayRecords = ref<DietRecord[]>([]);
  const todaySummary = ref<RecordSummary | null>(null);

  /** foodId → 完整食物对象缓存（RecipeItem/DietRecord 只有 foodId，无名称与营养素） */
  const foodCache = ref<Record<number, Food>>({});

  /** 记录页「手动添加」跨 tab 传参：pickMode=true 时食物库页进入挑选模式 */
  const pickMode = ref(false);

  function setPickMode(v: boolean): void {
    pickMode.value = v;
  }

  function setRecipe(recipe: DailyRecipe): void {
    todayRecipe.value = recipe;
  }

  function setRecords(records: DietRecord[]): void {
    todayRecords.value = records;
  }

  function setSummary(summary: RecordSummary): void {
    todaySummary.value = summary;
    todayRecords.value = summary.records || [];
  }

  /** 批量补齐 foodId 对应的食物信息（去重 + 跳过已缓存） */
  async function ensureFoodNames(foodIds: (number | null | undefined)[]): Promise<void> {
    const missing = [...new Set(foodIds.filter((id): id is number => typeof id === "number"))].filter(
      (id) => !(id in foodCache.value)
    );
    if (!missing.length) return;
    const results = await Promise.allSettled(missing.map((id) => foodApi.getById(id)));
    const patch: Record<number, Food> = {};
    results.forEach((r, i) => {
      const id = missing[i];
      patch[id] =
        r.status === "fulfilled"
          ? r.value
          : { ...UNKNOWN_FOOD, id, name: "未知食物" };
    });
    foodCache.value = { ...foodCache.value, ...patch };
  }

  function foodName(id: number): string {
    return foodCache.value[id]?.name ?? "加载中…";
  }

  /** 取完整食物信息（含钠钾等营养素），未缓存返回 null */
  function foodOf(id: number): Food | null {
    return foodCache.value[id] ?? null;
  }

  function clear(): void {
    todayRecipe.value = null;
    todayRecords.value = [];
    todaySummary.value = null;
  }

  return {
    todayRecipe,
    todayRecords,
    todaySummary,
    foodCache,
    pickMode,
    setPickMode,
    setRecipe,
    setRecords,
    setSummary,
    ensureFoodNames,
    foodName,
    foodOf,
    clear,
  };
});
