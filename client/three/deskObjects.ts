import * as THREE from 'three';
import type { DeskObjectId, PlayerId } from '../../shared';

const PLAYER_COLORS: Record<PlayerId, { primary: number; trim: number; badge: number }> = {
  P1: { primary: 0xf59e0b, trim: 0xfef3c7, badge: 0xd97706 }, // Warm Amber
  P2: { primary: 0x3b82f6, trim: 0xdbeafe, badge: 0x1d4ed8 }, // Cool Cobalt
};

function makeRoundedBoxShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

let cachedPaperTexture: THREE.CanvasTexture | null = null;

function createPaperTexture(): THREE.CanvasTexture {
  if (cachedPaperTexture) {
    return cachedPaperTexture;
  }
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f5f0e4';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(59, 130, 246, 0.45)';
  ctx.lineWidth = 2;
  for (let y = 20; y < 256; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
  ctx.beginPath();
  ctx.moveTo(36, 0);
  ctx.lineTo(36, 256);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedPaperTexture = tex;
  return tex;
}

function makeRoundedBoxHole(w: number, h: number, r: number): THREE.Path {
  const p = new THREE.Path();
  const hw = w / 2;
  const hh = h / 2;
  // Clockwise winding for shape holes
  p.moveTo(-hw + r, -hh);
  p.quadraticCurveTo(-hw, -hh, -hw, -hh + r);
  p.lineTo(-hw, hh - r);
  p.quadraticCurveTo(-hw, hh, -hw + r, hh);
  p.lineTo(hw - r, hh);
  p.quadraticCurveTo(hw, hh, hw, hh - r);
  p.lineTo(hw, -hh + r);
  p.quadraticCurveTo(hw, -hh, hw - r, -hh);
  p.closePath();
  return p;
}

function addTeamBaseRing(
  group: THREE.Group,
  owner: PlayerId,
  radius: number,
): void {
  const palette = PLAYER_COLORS[owner];
  const outerSide = radius * 1.98;
  const innerSide = radius * 1.72;
  const frameShape = makeRoundedBoxShape(outerSide, outerSide, 0.055);
  frameShape.holes.push(makeRoundedBoxHole(innerSide, innerSide, 0.038));

  const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  frameGeo.rotateX(-Math.PI / 2);
  const frameMat = new THREE.MeshStandardMaterial({
    color: palette.primary,
    roughness: 0.35,
    metalness: 0.25,
    emissive: palette.primary,
    emissiveIntensity: 0.14,
  });
  const frame = new THREE.Mesh(frameGeo, frameMat);
  frame.position.y = 0.012;
  frame.castShadow = false;
  frame.receiveShadow = true;
  group.add(frame);
}

export function createDeskObjectGroup(
  objectId: DeskObjectId,
  owner: PlayerId,
  isSoftwareGl = false,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `piece-${objectId}-${owner}`;
  const palette = PLAYER_COLORS[owner];

  switch (objectId) {
    case 'eraser': {
      // 4-part beveled pink/blue rubber block + cardboard sleeve
      const rubberShape = makeRoundedBoxShape(0.68, 0.34, 0.06);
      const pinkGeo = new THREE.ExtrudeGeometry(rubberShape, {
        depth: 0.19,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.025,
        bevelSegments: 3,
      });
      pinkGeo.rotateX(-Math.PI / 2);
      pinkGeo.center();
      const pinkMat = new THREE.MeshStandardMaterial({
        color: owner === 'P1' ? 0xe86b72 : 0xe05d67,
        roughness: 0.88,
        metalness: 0.02,
      });
      const pinkBody = new THREE.Mesh(pinkGeo, pinkMat);
      pinkBody.position.set(-0.08, 0.13, 0);
      group.add(pinkBody);

      const blueShape = makeRoundedBoxShape(0.24, 0.34, 0.05);
      const blueGeo = new THREE.ExtrudeGeometry(blueShape, {
        depth: 0.19,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.025,
        bevelSegments: 3,
      });
      blueGeo.rotateX(-Math.PI / 2);
      blueGeo.center();
      const blueMat = new THREE.MeshStandardMaterial({
        color: 0x3b6cb7,
        roughness: 0.84,
        metalness: 0.04,
      });
      const blueTip = new THREE.Mesh(blueGeo, blueMat);
      blueTip.position.set(0.32, 0.13, 0);
      group.add(blueTip);

      // Paper sleeve wrap
      const sleeveGeo = new THREE.BoxGeometry(0.36, 0.265, 0.405);
      const sleeveMat = new THREE.MeshStandardMaterial({
        color: 0xf4f1ea,
        roughness: 0.65,
        metalness: 0.05,
      });
      const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
      sleeve.position.set(-0.08, 0.132, 0);
      group.add(sleeve);

      // Colored team stripe on sleeve
      const stripeGeo = new THREE.BoxGeometry(0.09, 0.274, 0.414);
      const stripeMat = new THREE.MeshStandardMaterial({
        color: palette.primary,
        roughness: 0.4,
        metalness: 0.15,
      });
      const stripe = new THREE.Mesh(stripeGeo, stripeMat);
      stripe.position.set(-0.15, 0.132, 0);
      group.add(stripe);

      addTeamBaseRing(group, owner, 0.48);
      break;
    }

    case 'pen_cap': {
      // 4-part landscape pen cap lying horizontally on its side: lathe barrel, metallic plug, collar, pocket clip
      const capSubGroup = new THREE.Group();
      const bodyPts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.18, 0.0),
        new THREE.Vector2(0.165, 0.34),
        new THREE.Vector2(0.145, 0.68),
        new THREE.Vector2(0.125, 0.78),
        new THREE.Vector2(0.0, 0.8),
      ];
      const capGeo = new THREE.LatheGeometry(bodyPts, 24);
      const capMat = new THREE.MeshPhysicalMaterial({
        color: owner === 'P1' ? 0xd97706 : 0x2563eb,
        roughness: 0.22,
        metalness: 0.08,
        clearcoat: 0.85,
        clearcoatRoughness: 0.15,
      });
      const capMesh = new THREE.Mesh(capGeo, capMat);
      capSubGroup.add(capMesh);

      // Metallic top plug
      const plugGeo = new THREE.CylinderGeometry(0.095, 0.125, 0.09, 20);
      const metalMat = new THREE.MeshStandardMaterial({
        color: 0xe4e4e7,
        roughness: 0.2,
        metalness: 0.9,
      });
      const plug = new THREE.Mesh(plugGeo, metalMat);
      plug.position.y = 0.8;
      capSubGroup.add(plug);

      // Pocket clip
      const clipShape = makeRoundedBoxShape(0.065, 0.56, 0.022);
      const clipGeo = new THREE.ExtrudeGeometry(clipShape, {
        depth: 0.036,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 2,
      });
      clipGeo.center();
      const clip = new THREE.Mesh(clipGeo, metalMat);
      clip.position.set(0.18, 0.48, 0);
      clip.rotation.z = -0.04;
      capSubGroup.add(clip);

      // Base collar ring
      const collarGeo = new THREE.TorusGeometry(0.182, 0.022, 10, 28);
      collarGeo.rotateX(Math.PI / 2);
      const collar = new THREE.Mesh(collarGeo, metalMat);
      collar.position.y = 0.035;
      capSubGroup.add(collar);

      // Lay pen cap horizontally in landscape orientation resting flush on the desk
      capSubGroup.rotation.z = Math.PI / 2;
      capSubGroup.rotation.x = 0.45;
      capSubGroup.position.set(0.4, 0.19, 0);
      group.add(capSubGroup);

      addTeamBaseRing(group, owner, 0.46);
      break;
    }

    case 'sharpener': {
      // 5-part brass/colored wedge sharpener + steel blade + recessed cone + screw
      const wedgeShape = new THREE.Shape();
      wedgeShape.moveTo(-0.34, 0);
      wedgeShape.lineTo(0.34, 0);
      wedgeShape.lineTo(0.34, 0.24);
      wedgeShape.lineTo(-0.34, 0.34);
      wedgeShape.closePath();

      const bodyGeo = new THREE.ExtrudeGeometry(wedgeShape, {
        depth: 0.44,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 3,
      });
      bodyGeo.center();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: owner === 'P1' ? 0xd49b38 : 0x4b749f,
        roughness: 0.32,
        metalness: 0.78,
      });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 0.19;
      group.add(body);

      // Recessed pencil bore cylinder
      const boreGeo = new THREE.CylinderGeometry(0.11, 0.07, 0.46, 20);
      boreGeo.rotateZ(Math.PI / 2);
      const boreMat = new THREE.MeshStandardMaterial({
        color: 0x18181b,
        roughness: 0.7,
        metalness: 0.3,
      });
      const bore = new THREE.Mesh(boreGeo, boreMat);
      bore.position.set(0.12, 0.17, 0);
      group.add(bore);

      // Steel blade plate
      const bladeGeo = new THREE.BoxGeometry(0.46, 0.025, 0.19);
      const steelMat = new THREE.MeshStandardMaterial({
        color: 0xe4e4e7,
        roughness: 0.18,
        metalness: 0.94,
      });
      const blade = new THREE.Mesh(bladeGeo, steelMat);
      blade.position.set(0, 0.345, 0);
      blade.rotation.z = -0.14;
      group.add(blade);

      // Brass screw head
      const screwGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.035, 16);
      const screw = new THREE.Mesh(screwGeo, steelMat);
      screw.position.set(-0.08, 0.365, 0);
      group.add(screw);

      addTeamBaseRing(group, owner, 0.46);
      break;
    }

    case 'marble': {
      // 4-part cat-eye glass marble sitting on a sleek display ring
      const standGeo = new THREE.TorusGeometry(0.22, 0.04, 12, 28);
      standGeo.rotateX(Math.PI / 2);
      const standMat = new THREE.MeshStandardMaterial({
        color: palette.primary,
        roughness: 0.3,
        metalness: 0.7,
      });
      const stand = new THREE.Mesh(standGeo, standMat);
      stand.position.y = 0.04;
      group.add(stand);

      // Twisted internal cat-eye ribbon
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.18, 0.15, -0.06),
        new THREE.Vector3(-0.05, 0.36, 0.1),
        new THREE.Vector3(0.08, 0.28, -0.1),
        new THREE.Vector3(0.18, 0.42, 0.05),
      ]);
      const swirlGeo = new THREE.TubeGeometry(curve, 24, 0.055, 8, false);
      const swirlMat = new THREE.MeshStandardMaterial({
        color: palette.primary,
        emissive: palette.primary,
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.15,
      });
      const swirl = new THREE.Mesh(swirlGeo, swirlMat);
      group.add(swirl);

      // Secondary inner swirl
      const curve2 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.14, 0.42, 0.06),
        new THREE.Vector3(0.0, 0.24, -0.08),
        new THREE.Vector3(0.16, 0.18, 0.08),
      ]);
      const swirl2Geo = new THREE.TubeGeometry(curve2, 20, 0.035, 8, false);
      const swirl2Mat = new THREE.MeshStandardMaterial({
        color: palette.trim,
        roughness: 0.3,
        metalness: 0.1,
      });
      group.add(new THREE.Mesh(swirl2Geo, swirl2Mat));

      // Outer glossy glass sphere (single-pass physical transparent glass, avoiding costly transmission pre-pass)
      const glassGeo = new THREE.SphereGeometry(0.32, 22, 18);
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xdff6ff,
        roughness: 0.06,
        metalness: 0.05,
        transparent: true,
        opacity: 0.44,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.55,
        depthWrite: false,
      });
      const sphere = new THREE.Mesh(glassGeo, glassMat);
      sphere.position.y = 0.33;
      sphere.renderOrder = 2;
      group.add(sphere);

      addTeamBaseRing(group, owner, 0.38);
      break;
    }

    case 'coin': {
      // 4-part minted coin resting slightly tilted on a pedestal or flat on rim
      const coinRadius = 0.36;
      const coinGeo = new THREE.CylinderGeometry(coinRadius, coinRadius, 0.08, 32);
      const goldMat = new THREE.MeshStandardMaterial({
        color: owner === 'P1' ? 0xf5b942 : 0xc0c8d8,
        roughness: 0.22,
        metalness: 0.92,
      });
      const coinBase = new THREE.Mesh(coinGeo, goldMat);
      coinBase.position.y = 0.05;
      group.add(coinBase);

      // Raised rim ring
      const rimGeo = new THREE.TorusGeometry(coinRadius - 0.035, 0.022, 10, 32);
      rimGeo.rotateX(Math.PI / 2);
      const rimMat = new THREE.MeshStandardMaterial({
        color: owner === 'P1' ? 0xd97706 : 0x64748b,
        roughness: 0.3,
        metalness: 0.88,
      });
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.y = 0.09;
      group.add(rim);

      // Embossed star medallion on top
      const star = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const r = i % 2 === 0 ? 0.2 : 0.085;
        const x = Math.cos(ang) * r;
        const y = Math.sin(ang) * r;
        if (i === 0) star.moveTo(x, y);
        else star.lineTo(x, y);
      }
      star.closePath();
      const starGeo = new THREE.ExtrudeGeometry(star, {
        depth: 0.025,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 2,
      });
      starGeo.rotateX(-Math.PI / 2);
      const starMat = new THREE.MeshStandardMaterial({
        color: palette.primary,
        roughness: 0.25,
        metalness: 0.85,
      });
      const starMesh = new THREE.Mesh(starGeo, starMat);
      starMesh.position.y = 0.085;
      group.add(starMesh);

      addTeamBaseRing(group, owner, 0.42);
      break;
    }

    case 'chalk': {
      // 4-part octagonal chalk stick + paper band + tip cap + snapped nub
      const stickGeo = new THREE.CylinderGeometry(0.125, 0.145, 0.62, 8);
      const chalkMat = new THREE.MeshStandardMaterial({
        color: owner === 'P1' ? 0xfaf5eb : 0xeef5ff,
        roughness: 0.96,
        metalness: 0.0,
      });
      const stick = new THREE.Mesh(stickGeo, chalkMat);
      stick.position.set(0, 0.31, 0);
      group.add(stick);

      // Paper wrapper collar
      const wrapGeo = new THREE.CylinderGeometry(0.148, 0.15, 0.22, 16);
      const wrapMat = new THREE.MeshStandardMaterial({
        color: palette.primary,
        roughness: 0.65,
        metalness: 0.05,
      });
      const wrap = new THREE.Mesh(wrapGeo, wrapMat);
      wrap.position.set(0, 0.14, 0);
      group.add(wrap);

      // Rounded dusty tip
      const tipGeo = new THREE.SphereGeometry(0.122, 12, 8);
      tipGeo.scale(1, 0.55, 1);
      const tip = new THREE.Mesh(tipGeo, chalkMat);
      tip.position.set(0, 0.62, 0);
      group.add(tip);

      // Small chalk nub lying beside stick
      const nubGeo = new THREE.CylinderGeometry(0.08, 0.085, 0.18, 8);
      nubGeo.rotateZ(Math.PI / 2);
      const nub = new THREE.Mesh(nubGeo, chalkMat);
      nub.position.set(0.24, 0.08, 0.14);
      nub.rotation.y = 0.6;
      group.add(nub);

      addTeamBaseRing(group, owner, 0.36);
      break;
    }

    case 'bottle_cap': {
      // 4-part crimped crown bottle cap: lathe dome, fluted skirt ring, painted face disc, inner seal
      const crownPts = [
        new THREE.Vector2(0.0, 0.18),
        new THREE.Vector2(0.25, 0.175),
        new THREE.Vector2(0.32, 0.13),
        new THREE.Vector2(0.37, 0.02),
        new THREE.Vector2(0.33, 0.02),
      ];
      const crownGeo = new THREE.LatheGeometry(crownPts, 28);
      const tinMat = new THREE.MeshStandardMaterial({
        color: palette.primary,
        roughness: 0.28,
        metalness: 0.8,
      });
      const crown = new THREE.Mesh(crownGeo, tinMat);
      group.add(crown);

      // Crimped teeth around skirt (16 ridges)
      const toothGeo = new THREE.CylinderGeometry(0.024, 0.032, 0.11, 6);
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const tooth = new THREE.Mesh(toothGeo, tinMat);
        tooth.position.set(Math.cos(ang) * 0.35, 0.06, Math.sin(ang) * 0.35);
        tooth.rotation.z = -Math.cos(ang) * 0.18;
        tooth.rotation.x = Math.sin(ang) * 0.18;
        group.add(tooth);
      }

      // Painted center emblem disc
      const discGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.02, 24);
      const discMat = new THREE.MeshStandardMaterial({
        color: palette.trim,
        roughness: 0.45,
        metalness: 0.2,
      });
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.position.y = 0.185;
      group.add(disc);

      addTeamBaseRing(group, owner, 0.43);
      break;
    }

    case 'paper_ball': {
      // 4-part crumpled note: displaced icosahedron core + 2 folded wing flaps + team band
      const paperTex = createPaperTexture();
      const paperMat = new THREE.MeshStandardMaterial({
        map: paperTex,
        color: 0xffffff,
        roughness: 0.9,
        metalness: 0.0,
        flatShading: true,
      });

      const coreGeo = new THREE.IcosahedronGeometry(0.3, 1);
      const pos = coreGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const n = 1 + 0.22 * Math.sin(vx * 11 + vy * 7) * Math.cos(vz * 9);
        pos.setXYZ(i, vx * n, vy * n, vz * n);
      }
      coreGeo.computeVertexNormals();
      const core = new THREE.Mesh(coreGeo, paperMat);
      core.position.y = 0.29;
      group.add(core);

      // Folded corner flaps
      const flapGeo = new THREE.ConeGeometry(0.16, 0.24, 3);
      const flap1 = new THREE.Mesh(flapGeo, paperMat);
      flap1.position.set(0.19, 0.42, 0.1);
      flap1.rotation.set(0.4, 0.2, -0.8);
      group.add(flap1);

      const flap2 = new THREE.Mesh(flapGeo, paperMat);
      flap2.position.set(-0.2, 0.36, -0.12);
      flap2.rotation.set(-0.6, 0.3, 0.9);
      group.add(flap2);

      // Colored highlighter mark patch on paper
      const markGeo = new THREE.SphereGeometry(0.12, 8, 8);
      const markMat = new THREE.MeshStandardMaterial({
        color: palette.primary,
        roughness: 0.75,
        metalness: 0.05,
        flatShading: true,
      });
      const mark = new THREE.Mesh(markGeo, markMat);
      mark.position.set(0.05, 0.47, 0.16);
      mark.scale.set(1.2, 0.4, 0.8);
      group.add(mark);

      addTeamBaseRing(group, owner, 0.41);
      break;
    }
  }

  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = !isSoftwareGl;
      child.receiveShadow = true;
    }
  });

  return group;
}
