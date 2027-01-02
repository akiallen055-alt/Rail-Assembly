// Component-level motion studies. Dimensions are in metres and the car's
// length, axle and up axes are X, Y, Z. The strokes are illustrative.
function createMechanism(entries, group, kind) {
  const parts = new Map(entries.map((entry) => [entry.id, entry]));
  const actions = [],
    cleanup = [];

  // Keep each original mesh in the car for picking. A few catalog items
  // contain both fixed and moving pieces, in railGeometry's source order.
  function previewGeometry({ mesh, set }) {
    const source = mesh.geometry;
    const preview = source.clone();
    mesh.geometry = preview;
    cleanup.push(() => {
      mesh.geometry = source;
      preview.dispose();
    });
    let end = 0;
    const spans = set.map((block) => {
      const start = end;
      end += block.pos.length;
      return { block, start, end };
    });
    return { from: source.attributes, to: preview.attributes, spans };
  }

  function translate(entry, offset) {
    const rest = entry.mesh.position.clone();
    const position = entry.mesh.position;
    actions.push((t) => offset(position.copy(rest), t));
    cleanup.push(() => position.copy(rest));
  }

  if (kind === "doors" && group >= 28 && group <= 33) {
    // First release the seals outboard, then move each complete leaf along
    // the guide. Reverse that order on closing. Part 17 is the fixed header.
    const side = Math.sign(parts.get(1).box.getCenter(vec()).y);
    const ease = (value) => {
      const x = clamp(value, 0, 1);
      return x * x * (3 - 2 * x);
    };
    for (const e of entries) {
      if (e.id > 16) continue;
      translate(e, (p, t) => {
        const travel = Math.min(t, 1 - t);
        p.y += side * 0.135 * ease(travel / 0.09);
        p.x += (e.id <= 8 ? -1 : 1) * 0.82 * ease((travel - 0.08) / 0.32);
      });
    }
  } else if (kind === "wheels" && (group === 10 || group === 11)) {
    // The two axles have different centres; the rear bogie is offset again.
    for (const [shaft, wheels, discs] of [
      [1, [2, 7], [4, 9]],
      [13, [14, 18], [16, 20]],
    ]) {
      const pivot = parts.get(shaft).box.getCenter(vec());
      for (const id of [shaft, ...wheels]) {
        const e = parts.get(id),
          mesh = e.mesh;
        const rest = mesh.matrix.clone(),
          auto = mesh.matrixAutoUpdate;
        mesh.matrixAutoUpdate = false;
        if (id !== shaft) {
          // A temporary witness mark makes even a polished, rotationally
          // symmetric wheel readable. It follows the actual wheel vertices.
          const { to } = previewGeometry(e);
          const positions = to.position.array;
          for (let i = 0; i < positions.length; i += 3) {
            const x = positions[i] - pivot.x,
              z = positions[i + 2] - pivot.z;
            if (z < -0.29 && Math.abs(x) < 0.028)
              to.albedo.array.set([255, 198, 40], i);
          }
        }
        actions.push((t) => {
          const angle = -2 * Math.PI * t;
          const c = Math.cos(angle),
            s = Math.sin(angle);
          // T(pivot) R_y T(-pivot); don't translate the selection or its
          // bounding box by the distance from the car's origin to the axle.
          mesh.matrix
            .makeRotationY(angle)
            .setPosition(
              pivot.x * (1 - c) - pivot.z * s,
              0,
              pivot.z * (1 - c) + pivot.x * s,
            );
          mesh.matrixWorldNeedsUpdate = true;
        });
        cleanup.push(() => {
          mesh.matrix.copy(rest);
          mesh.matrixAutoUpdate = auto;
          mesh.matrixWorldNeedsUpdate = true;
        });
      }
      for (const id of discs) {
        const { from, to, spans } = previewGeometry(parts.get(id));
        // The graphite caliper shares this draw call but not the rotor.
        const rotor = spans.filter(({ block }) => block.m !== 16);
        actions.push((t) => {
          const angle = -2 * Math.PI * t;
          const c = Math.cos(angle),
            s = Math.sin(angle);
          for (const { start, end } of rotor) {
            for (let i = start; i < end; i += 3) {
              const x = from.position.array[i] - pivot.x;
              const z = from.position.array[i + 2] - pivot.z;
              to.position.array[i] = pivot.x + c * x + s * z;
              to.position.array[i + 2] = pivot.z - s * x + c * z;
              const nx = from.normal.array[i],
                nz = from.normal.array[i + 2];
              // Clamp before packing, as the decoded normals are quantized.
              to.normal.array[i] = clamp(
                Math.round(c * nx + s * nz),
                -127,
                127,
              );
              to.normal.array[i + 2] = clamp(
                Math.round(c * nz - s * nx),
                -127,
                127,
              );
            }
          }
          to.position.needsUpdate = to.normal.needsUpdate = true;
        });
      }
    }
  } else if (kind === "suspension" && (group === 10 || group === 11)) {
    // Static wheel contact, sprung frame, then secondary air bellows. The
    // asymmetric air-spring stroke gives the secondary stage a slight lag.
    const compression = (t) => Math.sin(Math.PI * t) ** 2;
    const stroke = (t) => 0.052 * compression(t);
    for (const id of [23, 24, 25, 26])
      translate(parts.get(id), (p, t) => (p.z -= stroke(t)));

    for (const id of [3, 8, 15, 19, 5, 10, 17, 21, 6, 11]) {
      const e = parts.get(id);
      const axleBox = [3, 8, 15, 19].includes(id);
      const air = id === 6 || id === 11;
      const { from, to, spans } = previewGeometry(e);
      if (air) translate(e, (p, t) => (p.z -= stroke(t)));
      // The axle boxes contain the rigid bridge above each pair of coils.
      // The side frame fittings also contain four rubber bellows and a cap.
      const springs = new THREE.Box3();
      for (const { block } of spans) {
        if (!axleBox && block.m === (air ? 2 : 14)) springs.union(block.box);
      }
      const moving = spans.filter(({ block }) =>
        axleBox
          ? block.box.min.z > 0.7
          : !air || block.m === 2 || block.box.min.z > 0.89,
      );
      actions.push((t) => {
        const amount = air
          ? 0.034 * compression(t) * (1 - 0.18 * Math.sin(2 * Math.PI * t))
          : stroke(t);
        for (const { block, start, end } of moving) {
          const elastic = !axleBox && block.m === (air ? 2 : 14);
          const strain = elastic ? amount / (springs.max.z - springs.min.z) : 0;
          for (let i = start; i < end; i += 3) {
            const z = from.position.array[i + 2];
            to.position.array[i + 2] =
              z - (elastic ? (z - springs.min.z) * strain : amount);
            if (elastic) {
              // Inverse-transpose for a Z compression, up to normalization.
              to.normal.array[i] = Math.round(
                from.normal.array[i] * (1 - strain),
              );
              to.normal.array[i + 1] = Math.round(
                from.normal.array[i + 1] * (1 - strain),
              );
            }
          }
        }
        to.position.needsUpdate = true;
        if (!axleBox) to.normal.needsUpdate = true;
      });
    }
  }

  function refresh() {
    for (const { mesh } of entries) mesh.updateWorldMatrix(true, false);
  }
  return {
    pose(phase) {
      const t = phase - Math.floor(phase);
      for (const apply of actions) apply(t);
      refresh();
    },
    reset() {
      for (const restore of cleanup) restore();
      cleanup.length = actions.length = 0;
      refresh();
    },
  };
}
