import vipData from "@/data/calculators/vip.json";

export interface VipLevel {
  lv: number;
  exp: number;
  neu: string;
  buffs: string;
}

export interface VipSkin {
  name: string;
  unlock: string;
  slot: string;
  buff: string;
}

export const VIP_LEVELS: VipLevel[] = vipData.levels;
export const VIP_SKINS: VipSkin[] = vipData.skins;

export function calcVip(
  fromLv: number,
  toLv: number
): { exp: number; diamonds: number; valid: boolean } {
  if (toLv <= fromLv) return { exp: 0, diamonds: 0, valid: false };
  let exp = 0;
  for (let lv = fromLv + 1; lv <= toLv; lv++) {
    exp += VIP_LEVELS[lv - 1]?.exp ?? 0;
  }
  return { exp, diamonds: exp * 2, valid: true };
}
