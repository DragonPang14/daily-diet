<template>
  <view class="meal-card">
    <view class="meal-head">
      <text class="meal-tag" :class="tagClass">{{ mealName }}</text>
      <text class="meal-kcal">
        <text class="meal-kcal-num">{{ Math.round(totalKcal) }}</text> kcal
      </text>
      <text v-if="state === 'done'" class="meal-state done">✓ 已吃</text>
      <text v-else class="meal-state todo">待确认</text>
    </view>
    <view class="meal-items" v-if="items.length">
      <view class="meal-item" v-for="it in items" :key="it.id" @click="openDetail(it)">
        <view class="it-row">
          <text class="it-name">{{ dietStore.foodName(it.foodId) }}</text>
          <text class="it-pfc">{{ pfcText(it) }}</text>
          <text v-if="editable && state !== 'done'" class="it-sub" @click.stop="emit('substitute', it)">换</text>
        </view>
        <view class="it-meta">
          <text class="it-g">{{ Math.round(it.foodWeightG) }}g · {{ Math.round(it.energyKcal) }} kcal</text>
          <text class="it-more">详情 ›</text>
        </view>
      </view>
    </view>
    <view class="meal-items empty" v-else>
      <text class="it-g">该餐暂无推荐食材</text>
    </view>
    <view class="meal-acts" v-if="editable && state !== 'done' && items.length">
      <view class="btn-eat" @click.stop="emit('eat')">✓ 本餐已吃</view>
    </view>

    <!-- 食材营养详情弹层 -->
    <u-popup :show="detailShow" mode="bottom" :round="24" @close="detailShow = false">
      <view class="detail">
        <view class="grab"></view>
        <view class="detail-title">{{ detailFood?.name || dietStore.foodName(detailItem?.foodId || 0) }}</view>
        <view class="detail-sub" v-if="detailItem">
          推荐 {{ Math.round(detailItem.foodWeightG) }}g · {{ Math.round(detailItem.energyKcal) }} kcal
          <text v-if="detailFood?.category"> · {{ detailFood.category }}</text>
        </view>

        <view v-if="detailLoading" class="detail-loading">加载中…</view>
        <template v-else-if="detailFood && detailItem">
          <view class="detail-sec-title">本次推荐量（{{ Math.round(detailItem.foodWeightG) }}g）</view>
          <view class="nutri-grid">
            <view class="nutri-cell">
              <text class="nutri-name">碳水</text>
              <text class="nutri-val">{{ fmt(detailItem.carboG) }} g</text>
            </view>
            <view class="nutri-cell">
              <text class="nutri-name">蛋白</text>
              <text class="nutri-val">{{ fmt(detailItem.proteinG) }} g</text>
            </view>
            <view class="nutri-cell">
              <text class="nutri-name">脂肪</text>
              <text class="nutri-val">{{ fmt(detailItem.fatG) }} g</text>
            </view>
            <view class="nutri-cell">
              <text class="nutri-name">钠</text>
              <text class="nutri-val">{{ fmt(scaled(detailFood.sodiumMg)) }} mg</text>
            </view>
            <view class="nutri-cell">
              <text class="nutri-name">钾</text>
              <text class="nutri-val">{{ fmt(scaled(detailFood.potassiumMg)) }} mg</text>
            </view>
          </view>

          <view class="detail-sec-title">每 100g 参考值</view>
          <view class="per100">
            <text>碳水 {{ fmt(detailFood.carboG) }}g</text>
            <text>蛋白 {{ fmt(detailFood.proteinG) }}g</text>
            <text>脂肪 {{ fmt(detailFood.fatG) }}g</text>
            <text>钠 {{ fmt(detailFood.sodiumMg) }}mg</text>
            <text>钾 {{ fmt(detailFood.potassiumMg) }}mg</text>
          </view>
        </template>
        <view v-else class="detail-loading">暂无该食材的详细营养数据</view>
      </view>
    </u-popup>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import type { RecipeItem } from "@/api/recipe";
import type { Food } from "@/api/food";
import { useDietStore } from "@/store/diet";
import { sum } from "@/utils/calc";

/** 餐次卡片：首页/食谱页复用 */
const props = withDefaults(
  defineProps<{
    mealType: number;
    items: RecipeItem[];
    /** done=已吃（或部分记录），todo=待确认 */
    state?: "done" | "todo";
    /** 是否展示操作（已吃/换） */
    editable?: boolean;
  }>(),
  { state: "todo", editable: false }
);

const emit = defineEmits<{
  (e: "eat"): void;
  (e: "substitute", item: RecipeItem): void;
}>();

const dietStore = useDietStore();

const MEAL_MAP: Record<number, { name: string; cls: string }> = {
  1: { name: "早餐", cls: "t-breakfast" },
  2: { name: "午餐", cls: "t-lunch" },
  3: { name: "晚餐", cls: "t-dinner" },
  4: { name: "加餐", cls: "t-snack" },
};

const mealName = computed(() => MEAL_MAP[props.mealType]?.name ?? "餐次");
const tagClass = computed(() => MEAL_MAP[props.mealType]?.cls ?? "t-breakfast");
const totalKcal = computed(() => sum(props.items, (it) => Number(it.energyKcal) || 0));

// ===== 食材营养详情 =====
const detailShow = ref(false);
const detailItem = ref<RecipeItem | null>(null);
const detailFood = ref<Food | null>(null);
const detailLoading = ref(false);

/** 碳/蛋/脂热量占比（4/4/9 口径，与用户 PFC 目标一致） */
function pfcOf(it: RecipeItem): { carbo: number; protein: number; fat: number } | null {
  const c = (Number(it.carboG) || 0) * 4;
  const p = (Number(it.proteinG) || 0) * 4;
  const f = (Number(it.fatG) || 0) * 9;
  const total = c + p + f;
  if (total <= 0) return null;
  return {
    carbo: Math.round((c / total) * 100),
    protein: Math.round((p / total) * 100),
    fat: Math.round((f / total) * 100),
  };
}

function pfcText(it: RecipeItem): string {
  const r = pfcOf(it);
  return r ? `碳${r.carbo}% 蛋${r.protein}% 脂${r.fat}%` : "碳- 蛋- 脂-";
}

/** 点击食材：打开详情弹层，优先复用 store 缓存，缺失时按需拉取 */
async function openDetail(it: RecipeItem): Promise<void> {
  detailItem.value = it;
  detailShow.value = true;
  detailFood.value = dietStore.foodOf(it.foodId);
  if (detailFood.value) return;
  detailLoading.value = true;
  try {
    await dietStore.ensureFoodNames([it.foodId]);
    detailFood.value = dietStore.foodOf(it.foodId);
  } finally {
    detailLoading.value = false;
  }
}

/** 每 100g 营养值按推荐克数换算 */
function scaled(per100: number | undefined): number {
  const w = Number(detailItem.value?.foodWeightG) || 0;
  return ((Number(per100) || 0) * w) / 100;
}

function fmt(v: number | string | undefined | null): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return "0";
  return Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1);
}
</script>

<style scoped>
.meal-card {
  background: #fff;
  border-radius: 24rpx;
  padding: 22rpx 26rpx;
  box-shadow: 0 4rpx 20rpx rgba(30, 40, 60, 0.05);
}
.meal-head {
  display: flex;
  align-items: center;
}
.meal-tag {
  font-size: 22rpx;
  font-weight: 700;
  padding: 4rpx 16rpx;
  border-radius: 10rpx;
}
.t-breakfast {
  background: #fff4e5;
  color: #d48806;
}
.t-lunch {
  background: #e8f9f0;
  color: #06a856;
}
.t-dinner {
  background: #e8f0fe;
  color: #3b6fe0;
}
.t-snack {
  background: #f3e8ff;
  color: #7b3fe4;
}
.meal-kcal {
  margin-left: auto;
  font-size: 22rpx;
  color: #4e5561;
}
.meal-kcal-num {
  font-size: 28rpx;
  font-weight: 700;
  color: #1f2329;
}
.meal-state {
  margin-left: 16rpx;
  font-size: 22rpx;
}
.meal-state.done {
  color: #06a856;
  font-weight: 600;
}
.meal-state.todo {
  color: #8a919e;
}
.meal-items {
  margin-top: 12rpx;
}
.meal-item {
  padding: 10rpx 0;
  border-top: 1rpx dashed #f0f1f4;
}
.meal-item:first-child {
  border-top: none;
}
.meal-item:active {
  opacity: 0.65;
}
.it-row {
  display: flex;
  align-items: center;
}
.it-name {
  flex: 1;
  min-width: 0;
  font-size: 26rpx;
  color: #1f2329;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.it-pfc {
  flex: none;
  margin-left: 12rpx;
  font-size: 20rpx;
  color: #8a919e;
  background: #f5f6f8;
  border-radius: 8rpx;
  padding: 2rpx 10rpx;
}
.it-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 4rpx;
}
.it-g {
  font-size: 22rpx;
  color: #8a919e;
}
.it-more {
  font-size: 20rpx;
  color: #b0b6c0;
}
.it-sub {
  margin-left: 14rpx;
  flex: none;
  font-size: 20rpx;
  color: #06a856;
  border: 1rpx solid #9fe3c2;
  border-radius: 8rpx;
  padding: 2rpx 12rpx;
}
.meal-acts {
  margin-top: 16rpx;
  display: flex;
}
.btn-eat {
  flex: 1;
  background: #07c160;
  color: #fff;
  border-radius: 16rpx;
  text-align: center;
  font-size: 26rpx;
  font-weight: 600;
  padding: 14rpx 0;
}

/* ===== 食材营养详情弹层 ===== */
.detail {
  padding: 16rpx 32rpx 48rpx;
}
.grab {
  width: 72rpx;
  height: 8rpx;
  border-radius: 4rpx;
  background: #e3e6eb;
  margin: 8rpx auto 20rpx;
}
.detail-title {
  font-size: 32rpx;
  font-weight: 700;
  color: #1f2329;
}
.detail-sub {
  margin-top: 6rpx;
  font-size: 22rpx;
  color: #8a919e;
}
.detail-loading {
  padding: 48rpx 0;
  text-align: center;
  font-size: 24rpx;
  color: #8a919e;
}
.detail-sec-title {
  margin-top: 28rpx;
  margin-bottom: 12rpx;
  font-size: 22rpx;
  font-weight: 600;
  color: #4e5561;
}
.nutri-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}
.nutri-cell {
  flex: 1 1 28%;
  min-width: 180rpx;
  background: #f5f6f8;
  border-radius: 16rpx;
  padding: 16rpx 18rpx;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}
.nutri-name {
  font-size: 20rpx;
  color: #8a919e;
}
.nutri-val {
  font-size: 28rpx;
  font-weight: 700;
  color: #1f2329;
}
.per100 {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx 24rpx;
  font-size: 22rpx;
  color: #4e5561;
}
</style>
