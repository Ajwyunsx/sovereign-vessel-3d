import * as THREE from 'three';
import { createAnimeMaterial, addAnimeOutline } from '../rendering/AnimeShaders.js';
import {
  createAnimeFaceTextures,
  createLaceTexture,
  createStockingTexture,
  createSailorCollarTexture,
  createPleatedSkirtTexture,
  createMaidBodiceTexture,
  createNurseDressTexture,
  createHypnoSpiralTexture,
  createMagicCircleTexture
} from './FaceTextureFactory.js';
import {
  buildLoftedGeometry,
  buildPleatedSkirtGeometry,
  buildHairStrandGeometry,
  buildRibbonBowMesh,
  buildSculptedHandMesh,
  buildTaperedTendrilGeometry,
  buildRuffleRibbonGeometry
} from './GeometryUtils.js';

export const CHARACTER_ROSTER = {
  maid: {
    id: 'maid',
    codeTag: '经典女仆',
    fallbackArchetype: 'maid',
    defaultOutfit: 'maid',
    allowedOutfits: ['maid', 'nurse', 'jk_black', 'jk_white', 'original'],
    name: '莉莉丝',
    title: '专属女仆 · MAID',
    shortLabel: '女仆 · 莉莉丝',
    accentColor: '#d084ff',
    dominationColor: '#e040fb',
    hairMain: '#e6dff7',
    hairShadow: '#a693cc',
    hairSpec: '#ffffff',
    faceConfig: {
      skinBase: '#fff1ea',
      skinShadow: '#f5cec0',
      eyeTop: '#31125e',
      eyeMid: '#944dff',
      eyeBottom: '#f2c2ff',
      lashColor: '#1b1026',
      browColor: '#6f5e94',
      lipColor: '#f58ca8',
      beautyMark: true,
      expression: 'gentle'
    },
    mindsets: {
      devoted: [
        '只要是主人的愿望，莉莉丝的身心都会毫无保留地回应……',
        '微微弯腰静候在您身边，随时听从主人的下一个指令。',
        '被主人注视着的感觉，让呼吸与心跳都变得好安心呢。'
      ],
      shy: [
        '唔……主人靠得这么近看我，脸颊都发烫了……',
        '为什么身体完全顺从了这份念头……好害羞，可是不想抗拒……',
        '请、请不要一直盯着镜子里的莉莉丝看啦……'
      ],
      tsundere: [
        '就算您是主人，也不能随随便便篡改人家的心思……唔、怎么自己弯腰待命了！',
        '哼，才不是因为喜欢被您控制才这么乖巧的……真的不是哦！',
        '可恶……这股支配感让人根本没办法说「不」呢。'
      ],
      trance: [
        '意识像羽毛一样轻飘飘的……脑海里只剩下主人的声音……',
        '灵能丝线好温柔……莉莉丝现在是完全属于主人的精致人偶。',
        '不需要自己思考了……您想让我做什么，我的身体就会自动完成……'
      ],
      eager: [
        '主人辛苦啦！让莉莉丝在全身镜前为您优雅转个圈好不好？',
        '红茶与点心都准备好了，随时请您附身体验莉莉丝的视角哦~',
        '能成为主人最喜欢的女仆，是莉莉丝最大的骄傲！'
      ]
    },
    stateThoughts: {
      hypno: [
        '好温暖的螺旋光晕……眼睛移不开了……莉莉丝会绝对服从催眠指令……',
        '脑海里一圈一圈地旋转着……主人说的一切都是绝对的真理……',
        '身体自然地弯下腰待命了……请继续向莉莉丝下达催眠暗示吧……'
      ],
      tendril: [
        '暗影触手轻轻缠绕着双肩与手腕……完全被牵引着行动了……',
        '不用自己用力，随着主人的暗影丝触摆出最顺从的姿态……',
        '被您的触手本体彻底掌控了呢……莉莉丝哪儿也去不了了……'
      ],
      zombie: [
        '冰凉的幽冥雾气渗进意识里了……只有感染源主人的声音最清晰……',
        '思维变得好缓慢……女仆莉莉丝已转化为您的忠实幽冥侍从……',
        '要听从源头的呼唤……去把这份冰凉的服从也分享给其他人吧……'
      ],
      parasite: [
        '颈后的星界寄生体正在温柔地接管神经……呼吸和动作都与您同步了……',
        '寄生信号在脑海里闪烁……莉莉丝已成为您的完美宿主容器……',
        '听从蜂巢核心的指令，请通过我的眼睛去看这个世界吧……'
      ]
    },
    possessLine: '「意识交融了……现在，请您透过莉莉丝的双眼感受呼吸与一切吧，主人。」',
    actionLines: {
      bow_idle: '「微微弯腰垂手待命……莉莉丝完全服从主人的每一个命令。」',
      curtsy: '「谨遵您的指令，为您献上最标准的女仆屈膝礼。」',
      kneel: '「单膝俯首……莉莉丝的灵魂与身体永远归您支配。」',
      twirl: '「裙摆与蕾丝转起来的样子，主人喜欢吗？」',
      cute: '「这样歪着头微笑，有让您感到满意吗？」',
      mirror: '「已来到全身镜前，请尽情欣赏或附身检查每一个细节吧。」',
      summon: '「听到您的呼唤，莉莉丝立刻来到您面前弯腰候命了。」',
      catwalk: '「按照您的节奏，迈出优雅的步伐……」'
    }
  },
  nurse: {
    id: 'nurse',
    codeTag: '经典护士',
    fallbackArchetype: 'nurse',
    defaultOutfit: 'nurse',
    allowedOutfits: ['nurse', 'maid', 'jk_black', 'jk_white', 'original'],
    name: '赛琳娜',
    title: '白丝护士 · NURSE',
    shortLabel: '白丝护士 · 赛琳娜',
    accentColor: '#ff78a9',
    dominationColor: '#ff3d8b',
    hairMain: '#fad0c0',
    hairShadow: '#d68a7c',
    hairSpec: '#fff8f2',
    faceConfig: {
      skinBase: '#fff2eb',
      skinShadow: '#f7d0c2',
      eyeTop: '#164d59',
      eyeMid: '#37c5c9',
      eyeBottom: '#c9fff8',
      lashColor: '#261420',
      browColor: '#b36e62',
      lipColor: '#ff8aa6',
      beautyMark: false,
      expression: 'sweet'
    },
    mindsets: {
      devoted: [
        '今天也要全心全意照顾大人呢，无论什么指令我都会温柔照做。',
        '白丝与护士服都穿得整整齐齐，随时弯腰迎接大人的降临。',
        '大人的心意直接流进了心里……感觉好踏实呀。'
      ],
      shy: [
        '呀……大人的目光一直落在白丝袜上呢，呼吸都变急促了啦……',
        '明明我是护士，现在却完全被大人掌控了心跳与呼吸……',
        '脸好红……可身体却自己摆出了大人想看的姿势……'
      ],
      tsundere: [
        '喂、不要随便对护士小姐下达奇怪的心思指令啦……唔，腰怎么自己弯下来了！',
        '真是拿您没办法，这次就破例乖乖听话好了……仅此一次哦！',
        '这股无法违抗的支配感，简直比镇静剂还要让人头晕……'
      ],
      trance: [
        '心跳频率已与大人完全同步……请随意操控赛琳娜的每一个动作……',
        '思绪一片纯白宁静……只等待您的下一个心念写入……',
        '我是您专属的白丝护士人偶……请尽情支配我吧。'
      ],
      eager: [
        '大人，要不要附身到我身上，在镜子前看看白丝护士服的合身程度呀？',
        '随时可以为您转圈展示或者贴身陪护哦，请尽管吩咐！',
        '看到大人开心，赛琳娜也会觉得超级幸福呢~'
      ]
    },
    stateThoughts: {
      hypno: [
        '灵摆一晃一晃的……赛琳娜的眼皮好温柔地沉了下来……好听话……',
        '被深度催眠了呢……白丝护士的身心现在百分之百顺从大人……',
        '只要看着您的螺旋光环，就只想乖乖弯腰听候诊疗吩咐……'
      ],
      tendril: [
        '暗紫色的触手轻柔地托住手臂和腰肢……连呼吸节奏都被您掌握着……',
        '被您的暗影触手牵引着前行，这种绝对支配的感觉好令人沉醉……',
        '完全挣脱不开呢……赛琳娜甘愿成为您的提线白丝护士。'
      ],
      zombie: [
        '体温变凉了……翠绿色的幽冥灵光在眼里闪烁……只听命于感染源大人……',
        '护士小姐自己也被您感染转化啦……现在是乖巧听话的幽冥白丝僵尸……',
        '摇摇晃晃地走向您的身边……随时准备为您扩散这份感染……'
      ],
      parasite: [
        '晶莹的星界寄生体贴在颈后微微脉动……所有神经指令直接由您下达……',
        '好神奇的共生感……我的白丝双腿和双手都在听从寄生核心的微电信号……',
        '已完全接入大人的寄生蜂巢，请尽情操控赛琳娜这具宿主身体吧……'
      ]
    },
    possessLine: '「心跳与呼吸都交给大人接管了呢……低头看看白丝，再去照照镜子吧？」',
    actionLines: {
      bow_idle: '「赛琳娜微微倾身待命中……白丝护士随时听候大人差遣。」',
      curtsy: '「温柔的致意献给大人，今天的护理也请交给我。」',
      kneel: '「乖乖跪在大人面前……请下达更深入的心思指令吧。」',
      twirl: '「轻轻转一圈，洁白的护士裙与白丝有没有让您心动？」',
      cute: '「嘿嘿，这是只对大人展现的专属可爱姿势哦~」',
      mirror: '「站在镜子前啦，大人想从第一视角还是旁边欣赏呢？」',
      summon: '「赛琳娜小跑过来啦，有什么需要我做的吗？」',
      catwalk: '「迈着轻盈的步子为您展示全身曲线……」'
    }
  },
  jk: {
    id: 'jk',
    codeTag: '经典JK',
    fallbackArchetype: 'jk',
    defaultOutfit: 'jk_black',
    allowedOutfits: ['jk_black', 'jk_white', 'maid', 'nurse', 'original'],
    name: '凛',
    title: '黑制服少女 · BLACK JK',
    shortLabel: '黑JK · 凛',
    accentColor: '#ff476c',
    dominationColor: '#ff2457',
    hairMain: '#1e1a28',
    hairShadow: '#0d0a14',
    hairSpec: '#c6adff',
    faceConfig: {
      skinBase: '#fff1ea',
      skinShadow: '#f4cdbf',
      eyeTop: '#59081b',
      eyeMid: '#e62249',
      eyeBottom: '#ffb3c1',
      lashColor: '#120b16',
      browColor: '#241c2e',
      lipColor: '#f07890',
      beautyMark: false,
      expression: 'cool'
    },
    mindsets: {
      devoted: [
        '既然已经被你彻底支配，我就不会再有任何迟疑……听候差遣。',
        '黑色水手服与百褶裙，现在只为你一个人而存在。',
        '被你掌控心思的感觉……意外地并不讨厌。'
      ],
      shy: [
        '别、别靠这么近盯着我看啊……耳朵都红透了！',
        '唔……为什么心里明明想移开视线，眼睛却一直追着你转……',
        '穿着黑JK裙摆被你从第一视角操控什么的……太犯规了吧……'
      ],
      tsundere: [
        '啧……别以为改写我的心思就能让我彻底屈服……唔、怎么自己弯腰行礼了！？',
        '吵死了，我只是刚好想转个圈而已，才不是按你的命令做的！',
        '可恶……你这家伙的支配感怎么这么强，完全反抗不了……'
      ],
      trance: [
        '反抗的念头全都融化了……黑制服的身体与思绪都完全属于你……',
        '紫金色的光环在脑海里旋转……你的每一句话都是绝对真理……',
        '凛已进入绝对服从状态……请随意操控我的言行与内心。'
      ],
      eager: [
        '想试试黑制服 JK 的第一视角吗？随时附身过来吧，我不会抗拒的。',
        '去落地镜那边看看？这套黑色水手服配上绯红领结，确实很衬你眼光。',
        '接下来想让我做什么动作，直接下令就行。'
      ]
    },
    stateThoughts: {
      hypno: [
        '唔……那道金色螺旋一直在眼前转……原本想反抗的话全都忘掉了……',
        '眼神迷离下来了……穿着黑色JK服乖乖弯腰听候你的催眠指令……',
        '真是败给你了……在催眠光波里，我只能彻底顺从你的想法。'
      ],
      tendril: [
        '暗影触手缠上黑色水手服的肩线……身体完全被你的力量牵引住了……',
        '啧、手腕和动作都被你用触手摆弄着……可恶，完全没法违抗！',
        '黑制服配上你缠绕的暗紫触手……竟然有点帅气得让人屈服。'
      ],
      zombie: [
        '冰冷的翠绿灵雾蔓延全身……凛的理智被幽冥感染彻底同化了……',
        '眼神空灵发亮……黑色水手服僵尸少女，只回应感染源主人的呼唤。',
        '动作僵直却无比顺从……要去帮主人把这份感染带给其他人吗？'
      ],
      parasite: [
        '颈后传来微弱的生物脉冲……星界寄生体已经接管了我的运动中枢……',
        '哼……连思绪都被寄生虫同步成蜂巢一致了吗……身体完全归你操作了。',
        '寄生融合 100%，黑JK宿主「凛」等待核心指令。'
      ]
    },
    possessLine: '「啧……意识瞬间被你接管了。黑制服的身体、呼吸与视线，现在都归你支配。」',
    actionLines: {
      bow_idle: '「微微弯腰垂手待命……这样顺从的姿态，够让你满意了吧？」',
      curtsy: '「既然是你的命令……我会乖乖向你致意。」',
      kneel: '「单膝臣服……全天下只有你，有资格让我低下骄傲的头。」',
      twirl: '「黑百褶裙转起来的弧度……看够了没有？」',
      cute: '「哼，这种可爱的姿势也就只做给你一个人看。」',
      mirror: '「到镜子前面了。想附身进来看自己的黑JK模样吗？」',
      summon: '「叫我过来有什么事？说吧，我会照做的。」',
      catwalk: '「按你喜欢的步调走给你看……满意了吗？」'
    }
  }
};

function personalizeHeroineConfig(base, overrides) {
  const fromName = base.name;
  const toName = overrides.name;
  const swap = (s) => (typeof s === 'string' && fromName && toName ? s.split(fromName).join(toName) : s);
  const mapRecord = (rec) => {
    const out = {};
    for (const [k, v] of Object.entries(rec || {})) {
      out[k] = Array.isArray(v) ? v.map(swap) : swap(v);
    }
    return out;
  };
  return {
    ...base,
    ...overrides,
    mindsets: mapRecord(base.mindsets),
    stateThoughts: mapRecord(base.stateThoughts),
    actionLines: mapRecord(base.actionLines)
  };
}

// === 5 SELECTED HIGH-DETAIL OPEN-SOURCE HEROINES (A2, A4, A7, A8, A9) WITH LIVE OUTFIT WARDROBES! ===
CHARACTER_ROSTER.a2 = personalizeHeroineConfig(CHARACTER_ROSTER.maid, {
  id: 'a2',
  fallbackArchetype: 'maid',
  name: '蕾娜',
  codeTag: 'A2',
  title: '蜜金玫瑰女仆/护士 · A2',
  shortLabel: 'A2 · 蕾娜',
  accentColor: '#ffd27a',
  dominationColor: '#e040fb',
  defaultOutfit: 'maid',
  allowedOutfits: ['maid', 'nurse', 'original'],
  possessLine: '「蜜金玫瑰与紫钻瞳都属于主人了♥ 请透过蕾娜的双眼感受女仆与白丝护士的魅力吧~」'
});

CHARACTER_ROSTER.a4 = personalizeHeroineConfig(CHARACTER_ROSTER.nurse, {
  id: 'a4',
  fallbackArchetype: 'nurse',
  name: '露娜',
  codeTag: 'A4',
  title: '淡紫圆环眼护士/女仆 · A4',
  shortLabel: 'A4 · 露娜',
  accentColor: '#d99bff',
  dominationColor: '#ff3d8b',
  defaultOutfit: 'nurse',
  allowedOutfits: ['nurse', 'maid', 'original'],
  possessLine: '「天生迷离的圆环瞳孔已经完全倒映着您了♥ 白丝护士还是蕾丝女仆，露娜随时为您换装支配~」'
});

CHARACTER_ROSTER.a7 = personalizeHeroineConfig(CHARACTER_ROSTER.jk, {
  id: 'a7',
  fallbackArchetype: 'jk',
  name: '汐音',
  codeTag: 'A7',
  title: '卷双马尾黑/白丝JK · A7',
  shortLabel: 'A7 · 汐音',
  accentColor: '#ff5c8a',
  dominationColor: '#ff2457',
  defaultOutfit: 'jk_black',
  allowedOutfits: ['jk_black', 'jk_white', 'original'],
  possessLine: '「栗色卷双马尾配翡翠眼，黑色JK还是绝美白丝JK都由你一键切换……请尽情支配汐音吧♥」'
});

CHARACTER_ROSTER.a8 = personalizeHeroineConfig(CHARACTER_ROSTER.jk, {
  id: 'a8',
  fallbackArchetype: 'jk',
  name: '爱丽丝',
  codeTag: 'A8',
  title: '皇冠编发百变少女 · A8',
  shortLabel: 'A8 · 爱丽丝',
  accentColor: '#a6c8ff',
  dominationColor: '#8d5bff',
  defaultOutfit: 'jk_white',
  allowedOutfits: ['jk_white', 'jk_black', 'nurse', 'maid', 'original'],
  possessLine: '「戴着编发皇冠的爱丽丝，无论是白丝JK、黑丝JK还是护士女仆，都会开心地服从主人♥」'
});

CHARACTER_ROSTER.a9 = personalizeHeroineConfig(CHARACTER_ROSTER.maid, {
  id: 'a9',
  fallbackArchetype: 'maid',
  name: '桃奈',
  codeTag: 'A9',
  title: '蜜桃爱心瞳百变甜心 · A9',
  shortLabel: 'A9 · 桃奈',
  accentColor: '#ff96c5',
  dominationColor: '#ff48b0',
  defaultOutfit: 'maid',
  allowedOutfits: ['maid', 'nurse', 'jk_black', 'jk_white', 'original'],
  possessLine: '「蜜桃双马尾与爱心高光眼全被主人俘获了♥ 女仆、白丝护士或JK，桃奈随时为您换装侍奉~」'
});

let sharedLaceTex = null;
let sharedSailorTex = null;
let sharedPleatTex = null;
let sharedMaidBodiceTex = null;
let sharedNurseDressTex = null;
let sharedHypnoTex = null;
let sharedCircleTextures = {};

function getLaceTex() {
  if (!sharedLaceTex) sharedLaceTex = createLaceTexture();
  return sharedLaceTex;
}
function getSailorTex() {
  if (!sharedSailorTex) sharedSailorTex = createSailorCollarTexture();
  return sharedSailorTex;
}
function getPleatTex() {
  if (!sharedPleatTex) sharedPleatTex = createPleatedSkirtTexture(28);
  return sharedPleatTex;
}
function getMaidBodiceTex() {
  if (!sharedMaidBodiceTex) sharedMaidBodiceTex = createMaidBodiceTexture();
  return sharedMaidBodiceTex;
}
function getNurseDressTex() {
  if (!sharedNurseDressTex) sharedNurseDressTex = createNurseDressTexture();
  return sharedNurseDressTex;
}
function getHypnoTex() {
  if (!sharedHypnoTex) sharedHypnoTex = createHypnoSpiralTexture();
  return sharedHypnoTex;
}
function getCircleTex(hex) {
  if (!sharedCircleTextures[hex]) {
    sharedCircleTextures[hex] = createMagicCircleTexture(hex, '#ffe082');
  }
  return sharedCircleTextures[hex];
}

/**
 * Refined 3D Anime Character Rig with:
 * - Organic chest/shoulder breathing physics & living eye blinks
 * - Sculpted hands with thumb & tapered fingers
 * - Obedient Bowing Idle ('bow_idle'), Graceful Curtsy, Kneel, Twirl, Cute, Zombie Sway
 * - 4 Interactive Control-State Visual Attachments: Hypno Spiral, 3D Coiled Shadow Tendrils,
 *   Spectral Zombie Talisman/Mist Rings, and Bioluminescent Neck Crystal Parasite!
 */
export class AnimeCharacterRig {
  constructor(charId) {
    this.id = charId;
    this.config = CHARACTER_ROSTER[charId];
    this.root = new THREE.Group();
    this.root.name = `vessel_${charId}`;

    this.animeMaterials = [];
    this.dominationLevel = 0.65;
    this.targetDomination = 0.65;

    // Control State & Mind/Behavior State
    this.controlState = 'normal'; // 'normal' | 'hypno' | 'tendril' | 'zombie' | 'parasite'
    this.controlProgress = 0; // 0..100 for interactive hypnosis/infection/parasite buildup!
    this.mindset = 'devoted';
    this.customThought = null;
    this.poseMode = 'idle'; // 'idle' | 'bow_idle' | 'curtsy' | 'kneel' | 'twirl' | 'cute' | 'catwalk'
    this.poseTimer = 0;
    this.animTime = Math.random() * 10;
    this.moveSpeed = 0;
    this.turnVelocity = 0;
    this.possessPulseTimer = 0;

    // Living Eye Blink State
    this.blinkCooldown = 2.4 + Math.random() * 2.5;
    this.blinkPhase = 0;

    // Smooth status blend floats
    this._extraEyeMix = 0;
    this._statusTintMix = 0;

    this.gazeWorldTarget = null;
    this.gazeEnabled = true;

    this.headVisualGroup = null;
    this.eyeAnchor = null;
    this.bones = {};
    this.hairSwayParts = [];
    this.stringAnchors = [];

    this._buildMaterials();
    this._buildSkeletonAndBody();
    this._buildFaceAndHair();
    this._buildOutfit();
    this._buildDominationEffects();
    this._buildControlStateAttachments();
  }

  _regMat(mat) {
    this.animeMaterials.push(mat);
    return mat;
  }

  _buildMaterials() {
    const cfg = this.config;
    const faceTextures = createAnimeFaceTextures(cfg.faceConfig);

    this.mats = {
      skin: this._regMat(
        createAnimeMaterial({
          color: cfg.faceConfig.skinBase,
          shadowColor: '#e7b5a8',
          rimColor: '#fff2f7',
          rimStrength: 0.26,
          specStrength: 0.05,
          specShininess: 18,
          skinSSS: 1.0,
          faceShadowSoft: 0.62,
          dominationColor: cfg.dominationColor
        })
      ),
      face: this._regMat(
        createAnimeMaterial({
          color: '#ffffff',
          shadowColor: '#f5d6ce',
          rimColor: '#fff2fa',
          rimStrength: 0.18,
          specStrength: 0.02,
          skinSSS: 0.85,
          faceShadowSoft: 1.0,
          map: faceTextures.normal,
          domMap: faceTextures.dominated,
          extraMap: faceTextures.infected,
          blinkMap: faceTextures.blink,
          dominationColor: cfg.dominationColor
        })
      ),
      hair: this._regMat(
        createAnimeMaterial({
          color: cfg.hairMain,
          shadowColor: cfg.hairShadow,
          rimColor: cfg.accentColor,
          rimStrength: 0.38,
          specColor: cfg.hairSpec,
          specStrength: 0.56,
          specShininess: 54,
          hairAniso: true,
          side: THREE.DoubleSide,
          dominationColor: cfg.dominationColor
        })
      ),
      maidBodice: this._regMat(
        createAnimeMaterial({
          color: '#ffffff',
          shadowColor: '#0e0b16',
          rimColor: cfg.accentColor,
          rimStrength: 0.36,
          map: getMaidBodiceTex(),
          side: THREE.DoubleSide,
          dominationColor: cfg.dominationColor
        })
      ),
      nurseBodice: this._regMat(
        createAnimeMaterial({
          color: '#ffffff',
          shadowColor: '#c3b5d9',
          rimColor: '#ffffff',
          rimStrength: 0.22,
          map: getNurseDressTex(),
          side: THREE.DoubleSide,
          dominationColor: cfg.dominationColor
        })
      ),
      blackCloth: this._regMat(
        createAnimeMaterial({
          color: '#1c1926',
          shadowColor: '#0e0b15',
          rimColor: cfg.accentColor,
          rimStrength: 0.40,
          specColor: '#dcd4ff',
          specStrength: 0.14,
          specShininess: 24,
          side: THREE.DoubleSide,
          dominationColor: cfg.dominationColor
        })
      ),
      jkPleatedCloth: this._regMat(
        createAnimeMaterial({
          color: '#ffffff',
          shadowColor: '#0c0914',
          rimColor: '#ff7096',
          rimStrength: 0.28,
          map: getPleatTex(),
          side: THREE.DoubleSide,
          dominationColor: cfg.dominationColor
        })
      ),
      whiteCloth: this._regMat(
        createAnimeMaterial({
          color: '#f4f1f8',
          shadowColor: '#c4b6da',
          rimColor: '#ffffff',
          rimStrength: 0.22,
          specStrength: 0.08,
          specShininess: 20,
          side: THREE.DoubleSide,
          dominationColor: cfg.dominationColor
        })
      ),
      sailorCollar: this._regMat(
        createAnimeMaterial({
          color: '#ffffff',
          shadowColor: '#0e0b15',
          rimColor: cfg.accentColor,
          rimStrength: 0.28,
          map: getSailorTex(),
          side: THREE.DoubleSide,
          dominationColor: cfg.dominationColor
        })
      ),
      lace: this._regMat(
        createAnimeMaterial({
          color: '#ffffff',
          shadowColor: '#dcd1ed',
          rimColor: '#ffffff',
          rimStrength: 0.30,
          map: getLaceTex(),
          alphaTest: 0.35,
          transparent: true,
          side: THREE.DoubleSide,
          dominationColor: cfg.dominationColor
        })
      ),
      crimson: this._regMat(
        createAnimeMaterial({
          color: '#dc204a',
          shadowColor: '#82102d',
          rimColor: '#ffa6be',
          rimStrength: 0.40,
          specColor: '#ffe0e8',
          specStrength: 0.28,
          specShininess: 34,
          side: THREE.DoubleSide,
          dominationColor: cfg.dominationColor
        })
      ),
      gold: this._regMat(
        createAnimeMaterial({
          color: '#ffd978',
          shadowColor: '#ba822e',
          rimColor: '#fff9d6',
          rimStrength: 0.55,
          specColor: '#ffffff',
          specStrength: 0.65,
          specShininess: 64,
          dominationColor: cfg.dominationColor
        })
      ),
      shoeGloss: this._regMat(
        createAnimeMaterial({
          color: this.id === 'nurse' ? '#fcfaff' : '#181421',
          shadowColor: this.id === 'nurse' ? '#cfc6de' : '#0a080f',
          rimColor: cfg.accentColor,
          rimStrength: 0.40,
          specColor: '#ffffff',
          specStrength: 0.58,
          specShininess: 72,
          dominationColor: cfg.dominationColor
        })
      )
    };

    if (this.id === 'nurse') {
      this.mats.stocking = this._regMat(
        createAnimeMaterial({
          color: '#f5f3fa',
          shadowColor: '#c9badc',
          rimColor: '#ffffff',
          rimStrength: 0.28,
          specColor: '#ffffff',
          specStrength: 0.22,
          specShininess: 32,
          sheerSilk: 0.72,
          skinUnderColor: '#f6cbb8',
          map: createStockingTexture('nurse_white'),
          dominationColor: cfg.dominationColor
        })
      );
    } else if (this.id === 'maid') {
      this.mats.stocking = this._regMat(
        createAnimeMaterial({
          color: '#2b2236',
          shadowColor: '#15101d',
          rimColor: '#dfc2ff',
          rimStrength: 0.40,
          specColor: '#f2e6ff',
          specStrength: 0.25,
          specShininess: 32,
          sheerSilk: 0.52,
          skinUnderColor: '#ecc0b2',
          map: createStockingTexture('maid_dark'),
          dominationColor: cfg.dominationColor
        })
      );
    } else {
      this.mats.stocking = this._regMat(
        createAnimeMaterial({
          color: '#1b1824',
          shadowColor: '#0c0a12',
          rimColor: '#ff7da0',
          rimStrength: 0.36,
          specColor: '#e2dcff',
          specStrength: 0.18,
          specShininess: 26,
          sheerSilk: 0.24,
          skinUnderColor: '#dfb5a8',
          map: createStockingTexture('jk_black'),
          dominationColor: cfg.dominationColor
        })
      );
    }
  }

  _buildSkeletonAndBody() {
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.88, 0);
    this.root.add(pelvis);
    this.bones.pelvis = pelvis;

    const spine = new THREE.Group();
    spine.position.set(0, 0.06, 0);
    pelvis.add(spine);
    this.bones.spine = spine;

    const chest = new THREE.Group();
    chest.position.set(0, 0.20, 0);
    spine.add(chest);
    this.bones.chest = chest;

    const neck = new THREE.Group();
    neck.position.set(0, 0.22, 0);
    chest.add(neck);
    this.bones.neck = neck;

    const head = new THREE.Group();
    head.position.set(0, 0.085, 0.004);
    neck.add(head);
    this.bones.head = head;

    this.eyeAnchor = new THREE.Object3D();
    this.eyeAnchor.position.set(0, 0.015, 0.055);
    head.add(this.eyeAnchor);

    this.headVisualGroup = new THREE.Group();
    head.add(this.headVisualGroup);

    // 1. Sculpted Feminine Torso with Tailored Outfit Fabric Texture
    const torsoMat =
      this.id === 'nurse'
        ? this.mats.nurseBodice
        : this.id === 'maid'
        ? this.mats.maidBodice
        : this.mats.blackCloth;
    const torsoGeo = buildLoftedGeometry(
      [
        { y: -0.07, rx: 0.105, rz: 0.088, backBulge: 0.016 },
        { y: -0.02, rx: 0.122, rz: 0.096, backBulge: 0.024 },
        { y: 0.04, rx: 0.100, rz: 0.080, backBulge: 0.010 },
        { y: 0.11, rx: 0.074, rz: 0.062 }, // super-graceful slender anime waist!
        { y: 0.17, rx: 0.089, rz: 0.073, frontBulge: 0.012 },
        { y: 0.24, rx: 0.112, rz: 0.086, frontBulge: 0.026, bustSplit: 0.032 },
        { y: 0.30, rx: 0.114, rz: 0.084, frontBulge: 0.024, bustSplit: 0.030 },
        { y: 0.36, rx: 0.115, rz: 0.070, frontBulge: 0.005 },
        { y: 0.415, rx: 0.118, rz: 0.056 },
        { y: 0.448, rx: 0.058, rz: 0.044 }
      ],
      48,
      { closeBottom: true, closeTop: true }
    );
    const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
    torsoMesh.position.y = -0.02;
    addAnimeOutline(torsoMesh, 0.0018, this.id === 'nurse' ? '#6c5878' : '#1b1126');
    spine.add(torsoMesh);

    if (this.id !== 'jk') {
      const collarSkinGeo = buildLoftedGeometry(
        [
          { y: 0.35, rx: 0.085, rz: 0.064, zOff: 0.014 },
          { y: 0.395, rx: 0.100, rz: 0.055, zOff: 0.008 },
          { y: 0.438, rx: 0.062, rz: 0.046, zOff: 0.004 }
        ],
        28
      );
      const collarSkin = new THREE.Mesh(collarSkinGeo, this.mats.skin);
      collarSkin.position.y = -0.015;
      spine.add(collarSkin);
    }

    const neckGeo = buildLoftedGeometry(
      [
        { y: -0.025, rx: 0.043, rz: 0.040 },
        { y: 0.03, rx: 0.035, rz: 0.034 },
        { y: 0.095, rx: 0.037, rz: 0.036 }
      ],
      24
    );
    neck.add(new THREE.Mesh(neckGeo, this.mats.skin));

    // 2. Graceful Legs with Smooth Knee Caps & Sheer Stockings
    for (const side of [-1, 1]) {
      const tag = side < 0 ? 'L' : 'R';
      const hipJoint = new THREE.Group();
      hipJoint.position.set(side * 0.065, -0.02, 0.0);
      pelvis.add(hipJoint);
      this.bones[`thigh${tag}`] = hipJoint;

      const stockingStartY = this.id === 'jk' ? -0.24 : -0.17;
      const upperThighGeo = buildLoftedGeometry(
        [
          { y: stockingStartY - 0.006, rx: 0.056, rz: 0.057 },
          { y: stockingStartY * 0.55, rx: 0.063, rz: 0.064 },
          { y: -0.03, rx: 0.068, rz: 0.069 },
          { y: 0.025, rx: 0.064, rz: 0.064 }
        ],
        30,
        { closeTop: true }
      );
      const upperThigh = new THREE.Mesh(upperThighGeo, this.mats.skin);
      addAnimeOutline(upperThigh, 0.0017, '#6d454c');
      hipJoint.add(upperThigh);

      const lowerThighGeo = buildLoftedGeometry(
        [
          { y: -0.415, rx: 0.040, rz: 0.041, v: 0.56 },
          { y: -0.32, rx: 0.046, rz: 0.048, v: 0.72 },
          { y: stockingStartY - 0.015, rx: 0.056, rz: 0.057, v: 0.96 },
          { y: stockingStartY, rx: 0.0575, rz: 0.0585, v: 1.0 }
        ],
        34
      );
      const lowerThigh = new THREE.Mesh(lowerThighGeo, this.mats.stocking);
      addAnimeOutline(lowerThigh, 0.0016, this.id === 'nurse' ? '#7a6585' : '#28182e');
      hipJoint.add(lowerThigh);

      // 3D Sculpted Scalloped Lace Garter Cuff Ring around upper thigh on Nurse & Maid!
      if (this.id === 'nurse' || this.id === 'maid') {
        const garterRuffle = new THREE.Mesh(
          buildPleatedSkirtGeometry({
            topRx: 0.058,
            topRz: 0.059,
            bottomRx: 0.064,
            bottomRz: 0.065,
            height: 0.026,
            pleats: 18,
            pleatDepth: 0.004,
            radialSegments: 54,
            heightSegments: 3
          }),
          this.mats.lace
        );
        garterRuffle.position.y = stockingStartY + 0.012;
        hipJoint.add(garterRuffle);

        const garterBow = buildRibbonBowMesh(this.mats.crimson, this.id === 'nurse' ? 0.36 : 0.30, 0.045);
        garterBow.position.set(side * 0.060, stockingStartY - 0.008, 0.015);
        garterBow.rotation.y = side * Math.PI * 0.44;
        hipJoint.add(garterBow);
      }

      const kneeJoint = new THREE.Group();
      kneeJoint.position.set(0, -0.40, 0);
      hipJoint.add(kneeJoint);
      this.bones[`shin${tag}`] = kneeJoint;

      const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.0415, 16, 12), this.mats.stocking);
      kneeCap.scale.set(0.98, 1.04, 1.02);
      kneeJoint.add(kneeCap);

      const shinGeo = buildLoftedGeometry(
        [
          { y: -0.42, rx: 0.026, rz: 0.028, v: 0.0 },
          { y: -0.31, rx: 0.032, rz: 0.034, v: 0.14 },
          { y: -0.17, rx: 0.044, rz: 0.047, backBulge: 0.008, v: 0.35 },
          { y: -0.06, rx: 0.042, rz: 0.043, v: 0.48 },
          { y: 0.015, rx: 0.040, rz: 0.041, v: 0.56 }
        ],
        30
      );
      const shinMesh = new THREE.Mesh(shinGeo, this.mats.stocking);
      addAnimeOutline(shinMesh, 0.0020, '#3b2434');
      kneeJoint.add(shinMesh);

      const foot = new THREE.Group();
      foot.position.set(0, -0.40, 0);
      kneeJoint.add(foot);
      this.bones[`foot${tag}`] = foot;
      this._buildShoe(foot);
    }

    // 3. Slender Arms & Sculpted Cute Anime Hands (with thumb + 4 dainty fingers!)
    for (const side of [-1, 1]) {
      const tag = side < 0 ? 'L' : 'R';
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.120, 0.184, 0);
      chest.add(shoulder);
      this.bones[`arm${tag}`] = shoulder;

      const upperArmMat = this.id === 'jk' ? this.mats.blackCloth : this.mats.skin;
      const capMat = this.id === 'nurse' ? this.mats.whiteCloth : this.mats.blackCloth;
      const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.031, 16, 12), capMat);
      shoulderCap.scale.set(0.92, 0.96, 0.92);
      shoulder.add(shoulderCap);

      const upperArmGeo = buildLoftedGeometry(
        [
          { y: -0.24, rx: 0.025, rz: 0.025 },
          { y: -0.12, rx: 0.028, rz: 0.029 },
          { y: -0.01, rx: 0.031, rz: 0.031 }
        ],
        20
      );
      const upperArm = new THREE.Mesh(upperArmGeo, upperArmMat);
      addAnimeOutline(upperArm, 0.0017, '#3b2434');
      shoulder.add(upperArm);

      if (this.id === 'maid') {
        const puffGeo = buildLoftedGeometry(
          [
            { y: -0.115, rx: 0.034, rz: 0.034 },
            { y: -0.065, rx: 0.050, rz: 0.050 },
            { y: -0.015, rx: 0.044, rz: 0.044 },
            { y: 0.020, rx: 0.030, rz: 0.030 }
          ],
          24
        );
        const puff = new THREE.Mesh(puffGeo, this.mats.blackCloth);
        addAnimeOutline(puff, 0.0017);
        shoulder.add(puff);

        const laceCuff = new THREE.Mesh(
          buildPleatedSkirtGeometry({
            topRx: 0.033,
            topRz: 0.033,
            bottomRx: 0.045,
            bottomRz: 0.045,
            height: 0.032,
            pleats: 14,
            pleatDepth: 0.004,
            radialSegments: 48,
            heightSegments: 3
          }),
          this.mats.lace
        );
        laceCuff.position.y = -0.108;
        shoulder.add(laceCuff);
      } else if (this.id === 'nurse') {
        const sleeveGeo = buildLoftedGeometry(
          [
            { y: -0.122, rx: 0.035, rz: 0.035 },
            { y: -0.058, rx: 0.037, rz: 0.037 },
            { y: 0.002, rx: 0.031, rz: 0.031 }
          ],
          22
        );
        const sleeve = new THREE.Mesh(sleeveGeo, this.mats.whiteCloth);
        addAnimeOutline(sleeve, 0.0015);
        shoulder.add(sleeve);

        const redCuff = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.004, 8, 22), this.mats.crimson);
        redCuff.rotation.x = Math.PI / 2;
        redCuff.position.y = -0.122;
        shoulder.add(redCuff);
      }

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.24, 0);
      shoulder.add(elbow);
      this.bones[`forearm${tag}`] = elbow;

      // Smooth anatomical elbow sphere so bent arms look silky and seamless!
      const forearmMat = this.id === 'jk' ? this.mats.blackCloth : this.mats.skin;
      elbow.add(new THREE.Mesh(new THREE.SphereGeometry(0.0255, 12, 10), forearmMat));
      const forearmGeo = buildLoftedGeometry(
        [
          { y: -0.22, rx: 0.020, rz: 0.018 },
          { y: -0.11, rx: 0.024, rz: 0.024 },
          { y: 0.0, rx: 0.026, rz: 0.026 }
        ],
        18
      );
      const forearm = new THREE.Mesh(forearmGeo, forearmMat);
      addAnimeOutline(forearm, 0.0017, '#3b2434');
      elbow.add(forearm);

      if (this.id === 'jk') {
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.024, 0.032, 18), this.mats.blackCloth);
        cuff.position.y = -0.205;
        elbow.add(cuff);
        const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0025, 6, 18), this.mats.whiteCloth);
        stripe.rotation.x = Math.PI / 2;
        stripe.position.y = -0.208;
        elbow.add(stripe);
      } else if (this.id === 'maid') {
        const wristRuffle = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0065, 6, 16), this.mats.whiteCloth);
        wristRuffle.rotation.x = Math.PI / 2;
        wristRuffle.position.y = -0.215;
        elbow.add(wristRuffle);
      }

      const hand = new THREE.Group();
      hand.position.set(0, -0.225, 0);
      elbow.add(hand);
      this.bones[`hand${tag}`] = hand;

      // Sculpted cute anime hand with thumb & tapered fingers!
      hand.add(buildSculptedHandMesh(this.mats.skin, side));

      const wristAnchor = new THREE.Object3D();
      wristAnchor.position.set(0, 0.01, 0);
      hand.add(wristAnchor);
      this.stringAnchors.push(wristAnchor);
    }
  }

  _buildShoe(footGroup) {
    const soleGeo = new THREE.CapsuleGeometry(0.030, 0.085, 8, 14);
    soleGeo.rotateX(Math.PI / 2);
    soleGeo.scale(1.0, 0.72, 1.0);
    const shoe = new THREE.Mesh(soleGeo, this.mats.shoeGloss);
    shoe.position.set(0, -0.048, 0.036);
    addAnimeOutline(shoe, 0.0018);
    footGroup.add(shoe);

    if (this.id !== 'jk') {
      const heel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.008, 0.046, 10), this.mats.shoeGloss);
      heel.position.set(0, -0.056, -0.020);
      footGroup.add(heel);

      const strap = new THREE.Mesh(
        new THREE.TorusGeometry(0.030, 0.0045, 6, 18),
        this.id === 'nurse' ? this.mats.crimson : this.mats.shoeGloss
      );
      strap.rotation.x = Math.PI / 2 + 0.18;
      strap.position.set(0, -0.016, 0.005);
      footGroup.add(strap);
    } else {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.012, 0.024), this.mats.blackCloth);
      band.position.set(0, -0.026, 0.042);
      footGroup.add(band);
    }
  }

  _buildFaceAndHair() {
    const hv = this.headVisualGroup;

    // Delicate Heart-Shaped Cute Anime Head with Subtle 3D Sculpted Nose Ridge!
    const headGeo = buildLoftedGeometry(
      [
        { y: -0.105, rx: 0.004, rz: 0.004 },
        { y: -0.092, rx: 0.027, rz: 0.034, zOff: 0.012 },
        { y: -0.066, rx: 0.054, rz: 0.065, zOff: 0.010, frontBulge: 0.005 },
        { y: -0.034, rx: 0.077, rz: 0.085, zOff: 0.006, frontBulge: 0.007, noseBump: 0.0055 },
        { y: -0.018, rx: 0.085, rz: 0.089, zOff: 0.004, frontBulge: 0.006, noseBump: 0.0092 }, // dainty 3D anime nose tip!
        { y: 0.006, rx: 0.090, rz: 0.092, zOff: 0.002, frontBulge: 0.004, noseBump: 0.0040 },
        { y: 0.050, rx: 0.095, rz: 0.096, zOff: 0.0 },
        { y: 0.094, rx: 0.086, rz: 0.088, zOff: -0.004 },
        { y: 0.124, rx: 0.056, rz: 0.060, zOff: -0.006 },
        { y: 0.135, rx: 0.005, rz: 0.005, zOff: -0.006 }
      ],
      56,
      { closeBottom: true, closeTop: true }
    );
    const headMesh = new THREE.Mesh(headGeo, this.mats.face);
    // Warm rosy-brown delicate anime ink outline (never harsh black around cute faces!)
    addAnimeOutline(headMesh, 0.0014, '#734a52');
    hv.add(headMesh);

    for (const side of [-1, 1]) {
      const earGeo = new THREE.SphereGeometry(0.016, 10, 8);
      earGeo.scale(0.40, 1.12, 0.70);
      const ear = new THREE.Mesh(earGeo, this.mats.skin);
      ear.position.set(side * 0.088, -0.015, -0.006);
      ear.rotation.z = side * -0.15;
      hv.add(ear);
    }

    const hairRoot = new THREE.Group();
    hv.add(hairRoot);

    const capGeo = new THREE.SphereGeometry(0.1025, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.70);
    const capMesh = new THREE.Mesh(capGeo, this.mats.hair);
    capMesh.position.set(0, 0.026, -0.008);
    capMesh.rotation.x = -0.22;
    addAnimeOutline(capMesh, 0.0017, '#2a1a33');
    hairRoot.add(capMesh);

    if (this.id !== 'jk') {
      const ahogeGeo = buildHairStrandGeometry(
        [
          [0, 0.126, 0.0],
          [0.014, 0.168, 0.01],
          [0.046, 0.156, 0.016]
        ],
        { width: 0.009, thickness: 0.005, segments: 10, taperStart: 0.45, taperEnd: 0.05 }
      );
      hairRoot.add(new THREE.Mesh(ahogeGeo, this.mats.hair));
    }

    // Lush 11-Strand Layered Wispy Anime Bangs (空气刘海 + 脸颊修饰碎发!)
    const bangSpecs = [
      { x: 0.0, tipX: 0.005, tipY: 0.024, zOut: 0.114, w: 0.016 },
      { x: -0.018, tipX: -0.012, tipY: 0.028, zOut: 0.112, w: 0.018 },
      { x: 0.018, tipX: 0.024, tipY: 0.027, zOut: 0.112, w: 0.018 },
      { x: -0.038, tipX: -0.032, tipY: 0.022, zOut: 0.108, w: 0.020 },
      { x: 0.038, tipX: 0.044, tipY: 0.022, zOut: 0.108, w: 0.020 },
      { x: -0.058, tipX: -0.068, tipY: 0.006, zOut: 0.100, w: 0.023 },
      { x: 0.058, tipX: 0.068, tipY: 0.006, zOut: 0.100, w: 0.023 },
      { x: -0.076, tipX: -0.088, tipY: -0.018, zOut: 0.088, w: 0.024 },
      { x: 0.076, tipX: 0.088, tipY: -0.018, zOut: 0.088, w: 0.024 },
      { x: -0.090, tipX: -0.098, tipY: -0.048, zOut: 0.072, w: 0.022 },
      { x: 0.090, tipX: 0.098, tipY: -0.048, zOut: 0.072, w: 0.022 }
    ];
    for (const b of bangSpecs) {
      const geo = buildHairStrandGeometry(
        [
          [b.x * 0.45, 0.130, 0.024],
          [b.x * 0.85, 0.108, b.zOut * 0.88],
          [b.x, 0.066, b.zOut],
          [b.tipX, b.tipY, b.zOut * 0.94]
        ],
        { width: b.w, thickness: 0.011, segments: 14, taperStart: 0.60, taperEnd: 0.04 }
      );
      const mesh = new THREE.Mesh(geo, this.mats.hair);
      addAnimeOutline(mesh, 0.0014, '#2a1a33');
      hairRoot.add(mesh);
    }

    // Double-layered Cheek-Framing Side Locks (inner delicate curl + outer silhouette lock!)
    const sideLen = this.id === 'jk' ? -0.18 : this.id === 'maid' ? -0.26 : -0.15;
    for (const side of [-1, 1]) {
      const lockGeo = buildHairStrandGeometry(
        [
          [side * 0.062, 0.115, 0.022],
          [side * 0.105, 0.045, 0.058],
          [side * 0.107, -0.045, 0.062],
          [side * 0.092, sideLen * 0.72, 0.052],
          [side * 0.072, sideLen, 0.036]
        ],
        { width: 0.025, thickness: 0.013, segments: 16, taperStart: 0.55, taperEnd: this.id === 'jk' ? 0.35 : 0.04 }
      );
      const lock = new THREE.Mesh(lockGeo, this.mats.hair);
      addAnimeOutline(lock, 0.0016, '#2a1a33');
      hairRoot.add(lock);

      // Soft inner cheek wisp hugging jawline for ultra-pretty framing
      const wispGeo = buildHairStrandGeometry(
        [
          [side * 0.075, 0.090, 0.048],
          [side * 0.098, 0.015, 0.068],
          [side * 0.086, -0.058, 0.065],
          [side * 0.062, -0.102, 0.048]
        ],
        { width: 0.014, thickness: 0.008, segments: 12, taperStart: 0.50, taperEnd: 0.04 }
      );
      hairRoot.add(new THREE.Mesh(wispGeo, this.mats.hair));
    }

    const backHairPivot = new THREE.Group();
    backHairPivot.position.set(0, 0.04, -0.065);
    hairRoot.add(backHairPivot);
    this.hairSwayParts.push({ group: backHairPivot, baseRotX: 0, factor: 1.0 });

    if (this.id === 'maid') {
      // 15 Lush Double-Layered Silver-Lavender Wavy Strands + Twin Cascading Side Curls!
      const strandCount = 15;
      for (let i = 0; i < strandCount; i++) {
        const frac = (i / (strandCount - 1)) * 2 - 1;
        const angle = frac * 1.18;
        const sx = Math.sin(angle) * 0.099;
        const sz = -Math.cos(angle) * 0.048;
        const wave = Math.cos(i * 1.35) * 0.022;
        const lenMod = (i % 2 === 0 ? 0.0 : 0.05);
        const geo = buildHairStrandGeometry(
          [
            [sx * 0.52, 0.08, 0.02],
            [sx * 1.06, -0.04, sz - 0.022],
            [sx * 1.24, -0.22, sz - 0.058 + wave],
            [sx * 1.38, -0.40, sz - 0.078 - wave],
            [sx * 1.26, -0.56 - lenMod, sz - 0.062]
          ],
          { width: 0.036, thickness: 0.017, segments: 18, taperStart: 0.62, taperEnd: 0.06 }
        );
        const strand = new THREE.Mesh(geo, this.mats.hair);
        addAnimeOutline(strand, 0.0017, '#2d1c3d');
        backHairPivot.add(strand);
      }
      // Adorable twin front-shoulder cascading curls on Maid!
      for (const side of [-1, 1]) {
        const curlGeo = buildHairStrandGeometry(
          [
            [side * 0.092, 0.02, 0.015],
            [side * 0.118, -0.10, 0.042],
            [side * 0.102, -0.22, 0.072],
            [side * 0.125, -0.34, 0.068],
            [side * 0.105, -0.43, 0.088]
          ],
          { width: 0.022, thickness: 0.014, segments: 18, taperStart: 0.55, taperEnd: 0.05 }
        );
        const curl = new THREE.Mesh(curlGeo, this.mats.hair);
        addAnimeOutline(curl, 0.0014, '#2d1c3d');
        backHairPivot.add(curl);
      }

      const headband = new THREE.Group();
      headband.position.set(0, 0.032, 0.010);
      headband.rotation.x = -0.16;
      hv.add(headband);

      headband.add(new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.010, 10, 32, Math.PI), this.mats.blackCloth));
      const laceArc = new THREE.Mesh(new THREE.RingGeometry(0.108, 0.144, 36, 1, 0.08, Math.PI - 0.16), this.mats.lace);
      laceArc.position.z = 0.004;
      headband.add(laceArc);

      for (const side of [-1, 1]) {
        const sideBow = buildRibbonBowMesh(this.mats.crimson, 0.36, 0.045);
        sideBow.position.set(side * 0.106, 0.018, 0.010);
        sideBow.rotation.z = side * -0.42;
        sideBow.rotation.y = side * 0.5;
        headband.add(sideBow);
      }
    } else if (this.id === 'nurse') {
      for (let i = -3; i <= 3; i++) {
        const a = i * 0.34;
        const sx = Math.sin(a) * 0.095;
        const sz = -Math.cos(a) * 0.04;
        const geo = buildHairStrandGeometry(
          [
            [sx * 0.6, 0.07, 0.02],
            [sx * 1.0, -0.02, sz - 0.015],
            [sx * 0.82, -0.11, sz - 0.008]
          ],
          { width: 0.038, thickness: 0.016, segments: 10, taperStart: 0.6, taperEnd: 0.12 }
        );
        backHairPivot.add(new THREE.Mesh(geo, this.mats.hair));
      }

      const ponyPivot = new THREE.Group();
      ponyPivot.position.set(0, 0.085, -0.088);
      hairRoot.add(ponyPivot);
      this.hairSwayParts.push({ group: ponyPivot, baseRotX: 0.18, factor: 1.45 });

      const ponyBow = buildRibbonBowMesh(this.mats.crimson, 0.62, 0.11);
      ponyBow.position.set(0, 0.008, -0.018);
      ponyBow.rotation.y = Math.PI;
      ponyPivot.add(ponyBow);

      const ponyStrands = 11;
      for (let i = 0; i < ponyStrands; i++) {
        const ang = (i / ponyStrands) * Math.PI * 2;
        const tier = i % 2 === 0 ? 1.0 : 0.72;
        const rx = Math.cos(ang) * 0.038 * tier;
        const rz = Math.sin(ang) * 0.030 * tier;
        const geo = buildHairStrandGeometry(
          [
            [0, 0, 0],
            [rx * 1.45, -0.055, -0.068 + rz],
            [rx * 2.35, -0.22, -0.125 + rz],
            [rx * 1.90, -0.40, -0.105 + rz * 0.8],
            [rx * 0.95, -0.52 - (1 - tier) * 0.14, -0.078]
          ],
          { width: 0.034, thickness: 0.016, segments: 16, taperStart: 0.42, taperEnd: 0.04 }
        );
        const strand = new THREE.Mesh(geo, this.mats.hair);
        addAnimeOutline(strand, 0.0016, '#4d262c');
        ponyPivot.add(strand);
      }

      const capGroup = new THREE.Group();
      capGroup.position.set(0.012, 0.132, 0.022);
      capGroup.rotation.set(-0.22, 0.06, -0.12);
      hv.add(capGroup);

      const capShape = new THREE.Shape();
      capShape.moveTo(-0.082, 0);
      capShape.lineTo(-0.092, 0.055);
      capShape.quadraticCurveTo(0, 0.085, 0.092, 0.055);
      capShape.lineTo(0.082, 0);
      capShape.closePath();

      const nurseCapGeo = new THREE.ExtrudeGeometry(capShape, {
        depth: 0.036,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2
      });
      nurseCapGeo.translate(0, 0, -0.018);
      const nurseCap = new THREE.Mesh(nurseCapGeo, this.mats.whiteCloth);
      addAnimeOutline(nurseCap, 0.0018, '#3d2638');
      capGroup.add(nurseCap);

      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.036, 0.006), this.mats.crimson);
      crossV.position.set(0, 0.036, 0.022);
      capGroup.add(crossV);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.012, 0.006), this.mats.crimson);
      crossH.position.set(0, 0.036, 0.022);
      capGroup.add(crossH);
    } else {
      // 15 Silky Glossy Obsidian-Black Hime-Cut Straight Flowing Sheets!
      const strandCount = 15;
      for (let i = 0; i < strandCount; i++) {
        const frac = (i / (strandCount - 1)) * 2 - 1;
        const angle = frac * 1.16;
        const sx = Math.sin(angle) * 0.098;
        const sz = -Math.cos(angle) * 0.048;
        const geo = buildHairStrandGeometry(
          [
            [sx * 0.52, 0.08, 0.02],
            [sx * 1.05, -0.05, sz - 0.018],
            [sx * 1.15, -0.26, sz - 0.038],
            [sx * 1.22, -0.48, sz - 0.048],
            [sx * 1.16, -0.64, sz - 0.046]
          ],
          { width: 0.036, thickness: 0.016, segments: 16, taperStart: 0.62, taperEnd: 0.12 }
        );
        const strand = new THREE.Mesh(geo, this.mats.hair);
        addAnimeOutline(strand, 0.0016, '#0c0814');
        backHairPivot.add(strand);
      }

      for (let k = 0; k < 2; k++) {
        const clip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.0065, 0.007), this.mats.crimson);
        clip.position.set(0.088, 0.054 - k * 0.012, 0.068);
        clip.rotation.set(0.1, -0.65, -0.35);
        hv.add(clip);
      }
    }
  }

  _buildOutfit() {
    const pelvis = this.bones.pelvis;
    const chest = this.bones.chest;
    const spine = this.bones.spine;
    const neck = this.bones.neck;

    const skirtPivot = new THREE.Group();
    skirtPivot.position.set(0, 0.04, 0);
    pelvis.add(skirtPivot);
    this.bones.skirt = skirtPivot;

    if (this.id === 'maid') {
      // Delicate velvet maid choker with tiny golden bell charm
      const choker = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.0045, 8, 20), this.mats.blackCloth);
      choker.rotation.x = Math.PI / 2;
      choker.position.set(0, 0.035, 0);
      neck.add(choker);
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), this.mats.gold);
      bell.position.set(0, 0.031, 0.042);
      neck.add(bell);

      const bibGeo = new THREE.CylinderGeometry(0.064, 0.088, 0.115, 22, 1, false, -Math.PI * 0.42, Math.PI * 0.84);
      const bib = new THREE.Mesh(bibGeo, this.mats.whiteCloth);
      bib.position.set(0, 0.125, 0.038);
      chest.add(bib);

      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.050, 0.010, 8, 22), this.mats.whiteCloth);
      collar.rotation.x = Math.PI / 2 + 0.16;
      collar.position.set(0, 0.215, 0.004);
      chest.add(collar);

      const neckBow = buildRibbonBowMesh(this.mats.crimson, 0.62, 0.09);
      neckBow.position.set(0, 0.188, 0.062);
      chest.add(neckBow);

      // Iconic 3D Ruffled Victorian Lace Maid Apron Shoulder Straps arching over both shoulders!
      for (const side of [-1, 1]) {
        const strapGeo = buildRuffleRibbonGeometry(
          [
            [side * 0.055, -0.11, 0.088],
            [side * 0.088, 0.08, 0.108],
            [side * 0.096, 0.215, 0.042],
            [side * 0.084, 0.205, -0.055],
            [side * 0.052, -0.11, -0.084]
          ],
          0.034,
          0.008,
          12,
          30
        );
        const strap = new THREE.Mesh(strapGeo, this.mats.lace);
        chest.add(strap);
      }

      const outerSkirtGeo = buildPleatedSkirtGeometry({
        topRx: 0.124,
        topRz: 0.104,
        bottomRx: 0.312,
        bottomRz: 0.302,
        height: 0.36,
        pleats: 20,
        pleatDepth: 0.020,
        hemWave: 0.008,
        radialSegments: 120
      });
      const outerSkirt = new THREE.Mesh(outerSkirtGeo, this.mats.blackCloth);
      addAnimeOutline(outerSkirt, 0.0020);
      skirtPivot.add(outerSkirt);

      const pettiGeo = buildPleatedSkirtGeometry({
        topRx: 0.122,
        topRz: 0.102,
        bottomRx: 0.318,
        bottomRz: 0.308,
        height: 0.39,
        pleats: 28,
        pleatDepth: 0.014,
        hemWave: 0.010,
        radialSegments: 120
      });
      const petti = new THREE.Mesh(pettiGeo, this.mats.lace);
      petti.position.y = -0.008;
      skirtPivot.add(petti);

      const apronGeo = buildPleatedSkirtGeometry({
        topRx: 0.132,
        topRz: 0.112,
        bottomRx: 0.326,
        bottomRz: 0.318,
        height: 0.32,
        pleats: 12,
        pleatDepth: 0.012,
        arcStart: -Math.PI * 0.42,
        arcEnd: Math.PI * 0.42,
        radialSegments: 64
      });
      const apron = new THREE.Mesh(apronGeo, this.mats.whiteCloth);
      apron.position.y = 0.004;
      addAnimeOutline(apron, 0.0017, '#3d2b4c');
      skirtPivot.add(apron);

      const sash = new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.015, 8, 28), this.mats.whiteCloth);
      sash.rotation.x = Math.PI / 2;
      sash.scale.set(1.0, 0.84, 1.0);
      sash.position.y = 0.09;
      spine.add(sash);

      const backBow = buildRibbonBowMesh(this.mats.whiteCloth, 1.25, 0.18);
      backBow.position.set(0, 0.085, -0.108);
      backBow.rotation.y = Math.PI;
      spine.add(backBow);
    } else if (this.id === 'nurse') {
      // Smooth Sculpted Draped Sweetheart Nurse Collar (replaces boxy collar rectangles!)
      const nurseCollarGeo = buildLoftedGeometry(
        [
          { y: 0.142, rx: 0.122, rz: 0.096, frontBulge: 0.012 },
          { y: 0.185, rx: 0.116, rz: 0.078, frontBulge: 0.006 },
          { y: 0.222, rx: 0.064, rz: 0.050 }
        ],
        32
      );
      const nurseCollar = new THREE.Mesh(nurseCollarGeo, this.mats.whiteCloth);
      addAnimeOutline(nurseCollar, 0.0014, '#70587a');
      chest.add(nurseCollar);

      // Crisp crimson neckline piping on Nurse collar
      const neckPiping = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.0042, 8, 24), this.mats.crimson);
      neckPiping.rotation.x = Math.PI / 2 + 0.18;
      neckPiping.position.set(0, 0.216, 0.006);
      chest.add(neckPiping);

      // Cute stethoscope collar loop around Nurse's neck!
      const stethLoop = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.0045, 6, 22, Math.PI * 1.3), this.mats.crimson);
      stethLoop.rotation.set(0.75, 0, Math.PI * 0.85);
      stethLoop.position.set(0, 0.192, 0.036);
      chest.add(stethLoop);

      const badgeBg = new THREE.Mesh(new THREE.CircleGeometry(0.022, 16), this.mats.whiteCloth);
      badgeBg.position.set(0.052, 0.122, 0.108);
      badgeBg.rotation.y = 0.32;
      chest.add(badgeBg);
      const cV = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.026, 0.004), this.mats.crimson);
      cV.position.z = 0.003;
      badgeBg.add(cV);
      const cH = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.008, 0.004), this.mats.crimson);
      cH.position.z = 0.003;
      badgeBg.add(cH);

      for (let i = 0; i < 3; i++) {
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 8), this.mats.gold);
        btn.position.set(0, 0.118 - i * 0.045, 0.100 - i * 0.008);
        chest.add(btn);
      }

      const belt = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.016, 8, 28), this.mats.crimson);
      belt.rotation.x = Math.PI / 2;
      belt.scale.set(1.02, 0.85, 1.0);
      belt.position.y = 0.095;
      spine.add(belt);

      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.012), this.mats.gold);
      buckle.position.set(0, 0.095, 0.088);
      spine.add(buckle);

      const backBow = buildRibbonBowMesh(this.mats.crimson, 0.92, 0.15);
      backBow.position.set(0, 0.095, -0.098);
      backBow.rotation.y = Math.PI;
      spine.add(backBow);

      const skirtGeo = buildPleatedSkirtGeometry({
        topRx: 0.124,
        topRz: 0.104,
        bottomRx: 0.264,
        bottomRz: 0.252,
        height: 0.30,
        pleats: 14,
        pleatDepth: 0.011,
        radialSegments: 96
      });
      const skirt = new THREE.Mesh(skirtGeo, this.mats.whiteCloth);
      addAnimeOutline(skirt, 0.0019, '#3d2838');
      skirtPivot.add(skirt);

      const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.256, 0.006, 8, 48), this.mats.crimson);
      hemTrim.rotation.x = Math.PI / 2;
      hemTrim.scale.set(1.03, 0.98, 1.0);
      hemTrim.position.y = -0.292;
      skirtPivot.add(hemTrim);
    } else {
      const capeGeo = buildLoftedGeometry(
        [
          { y: 0.105, rx: 0.136, rz: 0.108, frontBulge: 0.012, backBulge: 0.012, v: 0.0 },
          { y: 0.155, rx: 0.138, rz: 0.094, frontBulge: 0.010, backBulge: 0.010, v: 0.48 },
          { y: 0.205, rx: 0.134, rz: 0.072, v: 0.85 },
          { y: 0.232, rx: 0.068, rz: 0.052, v: 1.0 }
        ],
        36
      );
      const sailorCape = new THREE.Mesh(capeGeo, this.mats.sailorCollar);
      addAnimeOutline(sailorCape, 0.0017, '#0b0812');
      chest.add(sailorCape);

      const vInsert = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.095, 4), this.mats.whiteCloth);
      vInsert.rotation.x = Math.PI;
      vInsert.scale.set(1.0, 1.0, 0.35);
      vInsert.position.set(0, 0.165, 0.092);
      chest.add(vInsert);

      const jkBow = buildRibbonBowMesh(this.mats.crimson, 0.88, 0.16);
      jkBow.position.set(0, 0.118, 0.128);
      chest.add(jkBow);

      // Authentic 28-Pleat Sharp-Knife Black JK Skirt with rich vertical pleat-shadow texture!
      const jkSkirtGeo = buildPleatedSkirtGeometry({
        topRx: 0.126,
        topRz: 0.104,
        bottomRx: 0.272,
        bottomRz: 0.258,
        height: 0.315,
        pleats: 28,
        pleatDepth: 0.016,
        sharpKnife: true,
        radialSegments: 168
      });
      const jkSkirt = new THREE.Mesh(jkSkirtGeo, this.mats.jkPleatedCloth);
      addAnimeOutline(jkSkirt, 0.0018, '#0d0914');
      skirtPivot.add(jkSkirt);

      const waistBand = new THREE.Mesh(new THREE.TorusGeometry(0.116, 0.014, 8, 28), this.mats.blackCloth);
      waistBand.rotation.x = Math.PI / 2;
      waistBand.scale.set(1.04, 0.86, 1.0);
      waistBand.position.y = 0.045;
      pelvis.add(waistBand);
    }
  }

  _buildDominationEffects() {
    const color = new THREE.Color(this.config.dominationColor);
    const gold = new THREE.Color('#ffd86b');

    const halo = new THREE.Group();
    halo.position.set(0, 0.255, -0.015);
    this.headVisualGroup.add(halo);
    this.dominationHalo = halo;

    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const goldMat = new THREE.MeshBasicMaterial({
      color: gold,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.145, 0.160, 48), ringMat);
    outerRing.rotation.x = Math.PI / 2;
    halo.add(outerRing);

    const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.105, 0.114, 36), goldMat);
    innerRing.rotation.x = Math.PI / 2;
    halo.add(innerRing);

    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const spike = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), goldMat);
      spike.scale.set(0.55, 1.45, 0.55);
      spike.position.set(Math.cos(a) * 0.152, 0.016, Math.sin(a) * 0.152);
      halo.add(spike);
    }

    const haloAnchor = new THREE.Object3D();
    haloAnchor.position.set(0, 0.02, 0);
    halo.add(haloAnchor);
    this.stringAnchors.push(haloAnchor);

    const circleMat = new THREE.MeshBasicMaterial({
      map: getCircleTex(this.config.dominationColor),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const circleMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.55), circleMat);
    circleMesh.rotation.x = -Math.PI / 2;
    circleMesh.position.y = 0.018;
    this.root.add(circleMesh);
    this.footCircle = circleMesh;
  }

  /**
   * Builds the 4 dramatic 3D attachments for Hypno / Shadow Tendrils / Spectral Zombie / Astral Parasite!
   */
  _buildControlStateAttachments() {
    this.attachments = {};

    // 1. HYPNO: Spinning Golden-Pink Hypnotic Spiral Halo behind her head!
    const hypnoDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(0.52, 0.52),
      new THREE.MeshBasicMaterial({
        map: getHypnoTex(),
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    hypnoDisc.position.set(0, 0.04, -0.16);
    hypnoDisc.visible = false;
    this.headVisualGroup.add(hypnoDisc);
    this.attachments.hypno = hypnoDisc;

    // 2. TENDRIL: 4 Living 3D Sculpted Shadow Tendrils gracefully embracing shoulders/waist & swaying behind her!
    const tendrilGroup = new THREE.Group();
    tendrilGroup.visible = false;
    const tMat = new THREE.MeshStandardMaterial({
      color: '#1b0d2c',
      emissive: new THREE.Color('#9624f5'),
      emissiveIntensity: 0.52,
      roughness: 0.2,
      metalness: 0.65
    });
    this.bodyTendrils = [];
    for (const side of [-1, 1]) {
      // Shoulder-wrapping expressive dark-magic tendril
      const ptsUpper = [
        new THREE.Vector3(side * 0.04, 0.14, -0.10),
        new THREE.Vector3(side * 0.26, 0.28, -0.22),
        new THREE.Vector3(side * 0.42, 0.36, -0.05),
        new THREE.Vector3(side * 0.34, 0.26, 0.16)
      ];
      const upperMesh = new THREE.Mesh(buildTaperedTendrilGeometry(ptsUpper, 0.028, 0.006, 18, 8), tMat);
      tendrilGroup.add(upperMesh);
      this.bodyTendrils.push({ mesh: upperMesh, side, phase: side * 1.4 });

      // Lower-waist curving shadow ribbon tendril
      const ptsLower = [
        new THREE.Vector3(side * 0.05, 0.02, -0.11),
        new THREE.Vector3(side * 0.22, -0.04, -0.18),
        new THREE.Vector3(side * 0.32, 0.06, 0.04),
        new THREE.Vector3(side * 0.18, 0.04, 0.18)
      ];
      const lowerMesh = new THREE.Mesh(buildTaperedTendrilGeometry(ptsLower, 0.024, 0.005, 16, 8), tMat);
      tendrilGroup.add(lowerMesh);
      this.bodyTendrils.push({ mesh: lowerMesh, side, phase: side * 2.7 });
    }
    this.bones.chest.add(tendrilGroup);
    this.attachments.tendril = tendrilGroup;

    // 3. ZOMBIE: Orbiting Spectral Emerald-Violet Talisman Seals & Mist Halo!
    const zombieGroup = new THREE.Group();
    zombieGroup.visible = false;
    const zRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.012, 8, 36),
      new THREE.MeshBasicMaterial({ color: '#34f5b8', transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending })
    );
    zRing.rotation.x = Math.PI / 2;
    zRing.position.y = 0.10;
    zombieGroup.add(zRing);

    const talMat = new THREE.MeshBasicMaterial({
      color: '#c8ff8c',
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide
    });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const seal = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.17), talMat);
      seal.position.set(Math.cos(a) * 0.44, 0.18, Math.sin(a) * 0.44);
      seal.rotation.y = -a + Math.PI / 2;
      zombieGroup.add(seal);
    }
    this.bones.chest.add(zombieGroup);
    this.attachments.zombie = zombieGroup;

    // 4. PARASITE: Bioluminescent Crystal Symbiote Crest latched gracefully behind her nape/crown!
    const parasiteGroup = new THREE.Group();
    parasiteGroup.visible = false;
    const symMat = new THREE.MeshStandardMaterial({
      color: '#22ecff',
      emissive: new THREE.Color('#ff2fd8'),
      emissiveIntensity: 0.65,
      roughness: 0.15,
      metalness: 0.45
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 1), symMat);
    core.scale.set(0.85, 1.35, 0.65);
    core.position.set(0, 0.04, -0.075);
    parasiteGroup.add(core);

    for (const side of [-1, 1]) {
      const filPts = [
        new THREE.Vector3(0, 0.04, -0.075),
        new THREE.Vector3(side * 0.09, 0.08, -0.06),
        new THREE.Vector3(side * 0.13, 0.02, 0.02)
      ];
      parasiteGroup.add(new THREE.Mesh(buildTaperedTendrilGeometry(filPts, 0.011, 0.002, 12, 6), symMat));
    }
    this.bones.neck.add(parasiteGroup);
    this.attachments.parasite = parasiteGroup;
  }

  setControlState(stateName) {
    this.controlState = stateName;
    this.controlProgress = stateName === 'normal' ? 0 : 100;
    this.possessPulseTimer = 0.65;

    if (stateName === 'hypno') {
      this.setDominationTarget(1.0);
      this.setPose('bow_idle'); // Obedient bowing stance on hypnosis!
    } else if (stateName === 'tendril') {
      this.setDominationTarget(0.95);
      this.setPose('bow_idle');
    } else if (stateName === 'zombie') {
      this.setDominationTarget(0.88);
      this.setPose('idle');
    } else if (stateName === 'parasite') {
      this.setDominationTarget(1.0);
      this.setPose('bow_idle');
    } else {
      this.setDominationTarget(0.65);
      this.setPose('idle');
    }
  }

  setHeadVisible(visible) {
    if (this.headVisualGroup) {
      this.headVisualGroup.visible = visible;
    }
  }

  getEyeWorldPosition(out = new THREE.Vector3()) {
    this.root.updateMatrixWorld(true);
    return this.eyeAnchor.getWorldPosition(out);
  }

  setDominationTarget(val) {
    this.targetDomination = THREE.MathUtils.clamp(val, 0, 1);
  }

  setMindset(mindsetKey) {
    this.mindset = mindsetKey;
    this.customThought = null;
    if (mindsetKey === 'trance') this.setDominationTarget(1.0);
    else if (mindsetKey === 'devoted') this.setDominationTarget(0.85);
    else if (mindsetKey === 'shy') this.setDominationTarget(0.72);
    else if (mindsetKey === 'tsundere') this.setDominationTarget(0.55);
    else this.setDominationTarget(0.75);
    this.possessPulseTimer = 0.55;
  }

  triggerPossessPulse() {
    this.possessPulseTimer = 0.65;
  }

  setPose(poseName) {
    this.poseMode = poseName;
    this.poseTimer = 0;
  }

  getStringAnchorWorldPositions() {
    this.root.updateMatrixWorld(true);
    return this.stringAnchors.map((obj) => {
      const v = new THREE.Vector3();
      obj.getWorldPosition(v);
      return v;
    });
  }

  update(dt, opts = {}) {
    const { isPossessed = false, isFirstPersonSelf = false, fpPitch = 0 } = opts;
    this.animTime += dt;
    this.poseTimer += dt;
    if (this.possessPulseTimer > 0) this.possessPulseTimer = Math.max(0, this.possessPulseTimer - dt);

    // === 1. Living Natural Eye Blink ===
    this.blinkCooldown -= dt;
    if (this.blinkCooldown <= 0) {
      this.blinkPhase += dt * 7.2; // crisp ~0.14s blink cycle
      if (this.blinkPhase >= Math.PI) {
        this.blinkPhase = 0;
        this.blinkCooldown = this.controlState === 'hypno' ? 5.2 : 2.8 + Math.random() * 2.8;
      }
    }
    const blinkVal = this.blinkPhase > 0 ? Math.sin(this.blinkPhase) : 0;
    this.mats.face.uniforms.uBlink.value = blinkVal;

    // === 2. Control-State Shader Visuals (Hypno Spiral Eyes / Spectral Zombie Tint / Parasite Bio-Sheen) ===
    const isInfectedState = this.controlState === 'zombie' || this.controlState === 'parasite';
    const targetExtraEye = isInfectedState ? 0.94 : 0.0;
    const targetStatusMix = this.controlState === 'zombie' ? 0.52 : this.controlState === 'parasite' ? 0.25 : 0.0;
    this._extraEyeMix = THREE.MathUtils.lerp(this._extraEyeMix, targetExtraEye, Math.min(1, dt * 6));
    this._statusTintMix = THREE.MathUtils.lerp(this._statusTintMix, targetStatusMix, Math.min(1, dt * 5));

    const tintHex =
      this.controlState === 'zombie'
        ? '#cbe6dc'
        : this.controlState === 'parasite'
        ? '#daf2ff'
        : '#ffffff';
    const rimHex =
      this.controlState === 'zombie'
        ? '#34f5b8'
        : this.controlState === 'parasite'
        ? '#1ceeff'
        : this.controlState === 'hypno'
        ? '#ffd978'
        : this.config.dominationColor;

    this.dominationLevel = THREE.MathUtils.lerp(this.dominationLevel, this.targetDomination, Math.min(1, dt * 6.5));
    const pulse = this.possessPulseTimer > 0 ? Math.sin(this.possessPulseTimer * Math.PI * 3) * 0.35 : 0;
    const shaderDom = THREE.MathUtils.clamp(this.dominationLevel + pulse, 0, 1.28);

    for (const mat of this.animeMaterials) {
      mat.uniforms.uDomination.value = shaderDom;
      mat.uniforms.uDominationColor.value.set(rimHex);
      mat.uniforms.uStatusTint.value.set(tintHex);
      mat.uniforms.uStatusMix.value = this._statusTintMix;
    }
    this.mats.face.uniforms.uExtraMix.value = this._extraEyeMix;

    // Update 3D Control-State Attachments
    this.attachments.hypno.visible = this.controlState === 'hypno' && this.headVisualGroup.visible;
    if (this.attachments.hypno.visible) {
      this.attachments.hypno.rotation.z -= dt * 2.2;
    }

    this.attachments.tendril.visible = this.controlState === 'tendril';
    if (this.attachments.tendril.visible) {
      for (const bt of this.bodyTendrils) {
        bt.mesh.rotation.y = Math.sin(this.animTime * 2.6 + bt.phase) * 0.18;
        bt.mesh.rotation.z = Math.cos(this.animTime * 2.2 + bt.phase) * 0.14;
      }
    }

    this.attachments.zombie.visible = this.controlState === 'zombie';
    if (this.attachments.zombie.visible) {
      this.attachments.zombie.rotation.y += dt * 1.15;
      this.attachments.zombie.position.y = Math.sin(this.animTime * 2.4) * 0.04;
    }

    this.attachments.parasite.visible = this.controlState === 'parasite';
    if (this.attachments.parasite.visible) {
      const s = 1.0 + Math.sin(this.animTime * 5.2) * 0.08;
      this.attachments.parasite.scale.setScalar(s);
    }

    // Halo & Underfoot Magic Circle
    const haloScale = 0.01 + this.dominationLevel * 0.99 + Math.max(0, pulse) * 0.2;
    this.dominationHalo.scale.setScalar(haloScale);
    this.dominationHalo.visible = this.dominationLevel > 0.08;
    this.dominationHalo.rotation.y += dt * (1.0 + this.dominationLevel * 1.4);
    this.dominationHalo.position.y = 0.255 + Math.sin(this.animTime * 2.8) * 0.010;

    this.footCircle.material.opacity = isPossessed
      ? 0.42 + Math.sin(this.animTime * 3.5) * 0.08
      : this.dominationLevel * 0.24;
    this.footCircle.rotation.z -= dt * (isPossessed ? 0.65 : 0.25);

    // === 3. Organic Living Breathing Curve (Noticeable & Natural!) ===
    const breathRate =
      this.mindset === 'shy' || this.controlState === 'parasite'
        ? 2.85
        : this.controlState === 'hypno' || this.controlState === 'zombie'
        ? 1.55
        : 2.05;
    const breathWave = Math.sin(this.animTime * breathRate); // -1..1
    const breath01 = breathWave * 0.5 + 0.5;
    const breathDepth = this.mindset === 'shy' || this.poseMode === 'bow_idle' ? 1.35 : 1.0;

    // Gentle chest ribcage expansion & shoulder rise/fall!
    const b = this.bones;
    b.chest.scale.set(
      1.0 + breath01 * 0.022 * breathDepth,
      1.0 + breath01 * 0.012 * breathDepth,
      1.0 + breath01 * 0.042 * breathDepth
    );
    b.armL.position.y = 0.184 + breath01 * 0.0085 * breathDepth;
    b.armR.position.y = 0.184 + breath01 * 0.0085 * breathDepth;

    // === 4. Articulated Posture & Behavior Animation State Machine ===
    const t = this.animTime;
    const damp = Math.min(1, dt * 10);

    const tgt = {
      pelvisY: 0.88 + breathWave * 0.008,
      pelvisRx: 0,
      pelvisRy: 0,
      pelvisRz: 0,
      spineRx: 0.02 + breath01 * 0.018,
      spineRy: 0,
      chestRx: breathWave * 0.024 * breathDepth,
      chestRy: 0,
      headRx: -breathWave * 0.016,
      headRy: 0,
      headRz: Math.sin(t * 1.3) * 0.024,
      armL: [0.06, 0.0, 0.18],
      armR: [0.06, 0.0, -0.18],
      forearmL: [-0.22, 0, 0.06],
      forearmR: [-0.22, 0, -0.06],
      thighL: [0.0, 0, -0.04],
      thighR: [0.0, 0, 0.04],
      shinL: [0.04, 0, 0],
      shinR: [0.04, 0, 0],
      skirtRx: 0.0,
      skirtRz: 0.0
    };

    const pose = this.poseMode;

    if (this.moveSpeed > 0.25) {
      const isZombieWalk = this.controlState === 'zombie';
      const walkFreq = isZombieWalk ? 4.8 : pose === 'catwalk' ? 6.2 : 7.8;
      const phase = t * walkFreq;
      const s = Math.sin(phase);
      const c = Math.cos(phase);
      const stride = Math.min(1, this.moveSpeed / 3.8);
      tgt.pelvisY = 0.865 + Math.abs(c) * 0.024 * stride;
      tgt.pelvisRz = s * (isZombieWalk ? 0.11 : pose === 'catwalk' ? 0.075 : 0.042) * stride;
      tgt.spineRx = (isZombieWalk ? 0.22 : 0.06) * stride;
      tgt.chestRy = -s * 0.10 * stride;
      tgt.thighL = [s * 0.44 * stride, 0, -0.03];
      tgt.thighR = [-s * 0.44 * stride, 0, 0.03];
      tgt.shinL = [Math.max(0.05, -c * 0.55 + 0.24) * stride, 0, 0];
      tgt.shinR = [Math.max(0.05, c * 0.55 + 0.24) * stride, 0, 0];
      if (isZombieWalk) {
        // Stylized anime Jiangshi / Spectral Undead outstretched arms sway!
        tgt.armL = [-1.05 + s * 0.12, 0.08, 0.18];
        tgt.armR = [-1.05 - s * 0.12, -0.08, -0.18];
        tgt.forearmL = [-0.28, 0, 0];
        tgt.forearmR = [-0.28, 0, 0];
      } else {
        tgt.armL = [-s * 0.34 * stride + 0.06, 0, 0.20];
        tgt.armR = [s * 0.34 * stride + 0.06, 0, -0.20];
        tgt.forearmL = [-0.36 * stride - 0.16, 0, 0];
        tgt.forearmR = [-0.36 * stride - 0.16, 0, 0];
      }
      tgt.skirtRx = 0.07 * stride + Math.abs(s) * 0.04;
    } else if (pose === 'bow_idle') {
      // === OBEDIENT BOWING-FORWARD IDLE STANCE (弯腰待机服从!!) ===
      tgt.pelvisY = 0.835 + breathWave * 0.008;
      tgt.pelvisRx = 0.10;
      tgt.spineRx = 0.34 + breath01 * 0.03; // Graceful submissive forward waist bow!
      tgt.chestRx = 0.12 + breathWave * 0.028;
      tgt.headRx = -0.34; // Attentive upward gaze into the controller's eyes while bowing!
      tgt.headRz = Math.sin(t * 1.2) * 0.03;
      // Hands neatly & demurely clasped together in front of her skirt/lap!
      tgt.armL = [-0.36, 0.22, 0.16];
      tgt.armR = [-0.36, -0.22, -0.16];
      tgt.forearmL = [-0.62, 0.42, -0.18];
      tgt.forearmR = [-0.62, -0.42, 0.18];
      // Soft slightly bent knees
      tgt.thighL = [-0.14, 0, -0.03];
      tgt.thighR = [-0.14, 0, 0.03];
      tgt.shinL = [0.22, 0, 0];
      tgt.shinR = [0.22, 0, 0];
      tgt.skirtRx = 0.14;
    } else if (pose === 'kneel') {
      tgt.pelvisY = 0.56;
      tgt.spineRx = 0.16 + breath01 * 0.02;
      tgt.headRx = 0.10;
      tgt.thighL = [-0.94, 0.04, -0.04];
      tgt.shinL = [1.14, 0, 0];
      tgt.thighR = [0.24, 0, 0.04];
      tgt.shinR = [1.48, 0, 0];
      tgt.armR = [-0.72, 0.42, -0.18];
      tgt.forearmR = [-1.35, 0.4, 0.35];
      tgt.armL = [0.25, 0.1, 0.30];
      tgt.forearmL = [-0.45, 0, 0];
      tgt.skirtRx = -0.44;
    } else if (pose === 'curtsy') {
      const sway = Math.sin(t * 2.0) * 0.025;
      tgt.pelvisY = 0.78;
      tgt.spineRx = 0.22;
      tgt.headRx = 0.10;
      tgt.headRz = 0.08 + sway;
      tgt.armL = [-0.18, 0.15, 0.52];
      tgt.forearmL = [-0.52, 0, -0.25];
      tgt.armR = [-0.18, -0.15, -0.52];
      tgt.forearmR = [-0.52, 0, 0.25];
      tgt.thighL = [-0.28, 0.18, -0.05];
      tgt.shinL = [0.46, 0, 0];
      tgt.thighR = [0.22, -0.24, 0.10];
      tgt.shinR = [0.42, 0, 0];
      tgt.skirtRz = sway * 1.4;
    } else if (pose === 'twirl') {
      const spinDur = 1.75;
      if (this.poseTimer < spinDur) {
        const u = this.poseTimer / spinDur;
        const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        tgt.pelvisRy = ease * Math.PI * 2;
        tgt.pelvisY = 0.90 + Math.sin(u * Math.PI) * 0.045;
        tgt.armL = [-0.36, 0, 0.95];
        tgt.armR = [-0.36, 0, -0.95];
        tgt.forearmL = [-0.32, 0, 0.18];
        tgt.forearmR = [-0.32, 0, -0.18];
        tgt.skirtRx = 0.18 * Math.sin(u * Math.PI);
      } else {
        tgt.pelvisY = 0.87 + breathWave * 0.008;
        tgt.pelvisRy = 0.22;
        tgt.chestRy = -0.16;
        tgt.headRy = -0.08;
        tgt.headRz = 0.12;
        tgt.armR = [0.05, 0, -0.60];
        tgt.forearmR = [-0.25, 0, 0.94];
        tgt.armL = [-0.38, 0.25, 0.34];
        tgt.forearmL = [-1.15, 0, -0.2];
        tgt.thighL = [-0.12, 0.12, -0.06];
        tgt.shinL = [0.20, 0, 0];
        tgt.thighR = [0.04, -0.08, 0.06];
      }
    } else if (pose === 'cute') {
      const sway = Math.sin(t * 2.2) * 0.03;
      tgt.pelvisY = 0.875 + breathWave * 0.006;
      tgt.pelvisRy = -0.14;
      tgt.chestRy = 0.14;
      tgt.headRz = -0.14 + sway;
      tgt.armR = [-1.05, 0.45, -0.45];
      tgt.forearmR = [-1.55, 0.2, 0.28];
      tgt.armL = [-0.25, 0.18, 0.42];
      tgt.forearmL = [-0.65, 0, -0.12];
      tgt.thighL = [-0.10, 0.10, -0.05];
      tgt.shinL = [0.16, 0, 0];
    } else if (this.controlState === 'zombie') {
      // Eerie cute anime spectral undead idle sway!
      const sway = Math.sin(t * 1.4) * 0.06;
      tgt.pelvisY = 0.855 + breathWave * 0.008;
      tgt.spineRx = 0.22;
      tgt.headRx = -0.10;
      tgt.headRz = 0.16 + sway;
      tgt.armL = [-0.92, 0.05, 0.20 + sway * 0.5];
      tgt.armR = [-0.92, -0.05, -0.20 - sway * 0.5];
      tgt.forearmL = [-0.34, 0, 0];
      tgt.forearmR = [-0.34, 0, 0];
    } else {
      const sway = Math.sin(t * 1.5) * 0.025;
      if (this.mindset === 'shy') {
        tgt.headRx = 0.12;
        tgt.headRz = 0.10 + sway;
        tgt.armL = [-0.32, 0.35, 0.14];
        tgt.forearmL = [-0.92, 0.45, -0.2];
        tgt.armR = [-0.32, -0.35, -0.14];
        tgt.forearmR = [-0.92, -0.45, 0.2];
        tgt.thighL = [0, -0.10, -0.03];
        tgt.thighR = [0, 0.10, 0.03];
      } else if (this.mindset === 'trance') {
        tgt.pelvisY = 0.89 + breathWave * 0.012;
        tgt.headRx = -0.06 + Math.sin(t * 1.1) * 0.04;
        tgt.armL = [-0.22, 0, 0.36 + sway];
        tgt.armR = [-0.22, 0, -0.36 - sway];
        tgt.forearmL = [-0.42, 0, 0.12];
        tgt.forearmR = [-0.42, 0, -0.12];
      } else if (this.mindset === 'tsundere') {
        tgt.pelvisRy = -0.22;
        tgt.chestRy = 0.14;
        tgt.headRy = 0.18;
        tgt.armL = [-0.42, 0.55, 0.22];
        tgt.forearmL = [-1.25, 0.55, 0];
        tgt.armR = [-0.42, -0.55, -0.22];
        tgt.forearmR = [-1.25, -0.55, 0];
      } else {
        tgt.pelvisRy = this.id === 'jk' ? -0.10 : 0.06;
        tgt.chestRy = -tgt.pelvisRy * 0.6;
        tgt.armL = [0.05, 0, 0.18 + sway];
        tgt.armR = [-0.14, 0, -0.22 - sway];
        tgt.forearmL = [-0.22, 0, 0.06];
        tgt.forearmR = [-0.36, 0, -0.08];
      }
    }

    if (isFirstPersonSelf) {
      tgt.headRx = THREE.MathUtils.clamp(-fpPitch * 0.85, -0.55, 0.55);
      tgt.headRy = 0;
    } else if (this.gazeEnabled && this.gazeWorldTarget) {
      const headWorld = this.getEyeWorldPosition();
      const dx = this.gazeWorldTarget.x - headWorld.x;
      const dy = this.gazeWorldTarget.y - headWorld.y;
      const dz = this.gazeWorldTarget.z - headWorld.z;
      const worldAngle = Math.atan2(dx, dz);
      const localYaw = Math.atan2(
        Math.sin(worldAngle - this.root.rotation.y),
        Math.cos(worldAngle - this.root.rotation.y)
      );
      const horiz = Math.hypot(dx, dz) || 1;
      const localPitch = -Math.atan2(dy, horiz);
      if (Math.abs(localYaw) < 1.35) {
        tgt.headRy += THREE.MathUtils.clamp(localYaw * 0.65, -0.65, 0.65);
        tgt.headRx += THREE.MathUtils.clamp(localPitch * 0.55, -0.35, 0.35);
      }
    }

    b.pelvis.position.y = THREE.MathUtils.lerp(b.pelvis.position.y, tgt.pelvisY, damp);
    b.pelvis.rotation.x = THREE.MathUtils.lerp(b.pelvis.rotation.x, tgt.pelvisRx, damp);
    b.pelvis.rotation.y = THREE.MathUtils.lerp(b.pelvis.rotation.y, tgt.pelvisRy, damp);
    b.pelvis.rotation.z = THREE.MathUtils.lerp(b.pelvis.rotation.z, tgt.pelvisRz, damp);

    b.spine.rotation.x = THREE.MathUtils.lerp(b.spine.rotation.x, tgt.spineRx, damp);
    b.spine.rotation.y = THREE.MathUtils.lerp(b.spine.rotation.y, tgt.spineRy, damp);
    b.chest.rotation.x = THREE.MathUtils.lerp(b.chest.rotation.x, tgt.chestRx, damp);
    b.chest.rotation.y = THREE.MathUtils.lerp(b.chest.rotation.y, tgt.chestRy, damp);

    b.head.rotation.x = THREE.MathUtils.lerp(b.head.rotation.x, tgt.headRx, damp);
    b.head.rotation.y = THREE.MathUtils.lerp(b.head.rotation.y, tgt.headRy, damp);
    b.head.rotation.z = THREE.MathUtils.lerp(b.head.rotation.z, tgt.headRz, damp);

    const lerpVec3 = (euler, arr) => {
      euler.x = THREE.MathUtils.lerp(euler.x, arr[0], damp);
      euler.y = THREE.MathUtils.lerp(euler.y, arr[1], damp);
      euler.z = THREE.MathUtils.lerp(euler.z, arr[2], damp);
    };
    lerpVec3(b.armL.rotation, tgt.armL);
    lerpVec3(b.armR.rotation, tgt.armR);
    lerpVec3(b.forearmL.rotation, tgt.forearmL);
    lerpVec3(b.forearmR.rotation, tgt.forearmR);
    lerpVec3(b.thighL.rotation, tgt.thighL);
    lerpVec3(b.thighR.rotation, tgt.thighR);
    lerpVec3(b.shinL.rotation, tgt.shinL);
    lerpVec3(b.shinR.rotation, tgt.shinR);

    const speedLag = Math.min(0.35, this.moveSpeed * 0.055);
    b.skirt.rotation.x = THREE.MathUtils.lerp(b.skirt.rotation.x, tgt.skirtRx + speedLag * 0.35, damp);
    b.skirt.rotation.z = THREE.MathUtils.lerp(b.skirt.rotation.z, tgt.skirtRz + Math.sin(t * 2.0) * 0.02, damp);
    const kneelScaleX = pose === 'kneel' ? 1.14 : 1.0;
    const kneelScaleZ = pose === 'kneel' ? 1.24 : 1.0;
    b.skirt.scale.x = THREE.MathUtils.lerp(b.skirt.scale.x, kneelScaleX, damp);
    b.skirt.scale.z = THREE.MathUtils.lerp(b.skirt.scale.z, kneelScaleZ, damp);

    for (const h of this.hairSwayParts) {
      const targetHairX = h.baseRotX + speedLag * h.factor + Math.sin(t * 2.4) * 0.035;
      const targetHairZ = Math.sin(t * 1.9 + 1.0) * 0.035 + THREE.MathUtils.clamp(this.turnVelocity * 0.05, -0.3, 0.3);
      h.group.rotation.x = THREE.MathUtils.lerp(h.group.rotation.x, targetHairX, Math.min(1, dt * 7));
      h.group.rotation.z = THREE.MathUtils.lerp(h.group.rotation.z, targetHairZ, Math.min(1, dt * 7));
    }
  }
}
