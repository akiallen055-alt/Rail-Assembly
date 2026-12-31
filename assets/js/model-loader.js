// 模型資源用傳統腳本載入，直接以 file:// 開啟也不需要發出網路請求。
async function loadRailModel() {
  async function decompress(encoded) {
    const bytes = Uint8Array.fromBase64
      ? Uint8Array.fromBase64(encoded)
      : Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  function decodeGeometry(bytes, occlusion) {
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 0;
    let shadowOffset = 0;

    function readUint32() {
      const value = data.getUint32(offset, true);
      offset += 4;
      return value;
    }

    function readFloat32() {
      const value = data.getFloat32(offset, true);
      offset += 4;
      return value;
    }

    // 檔頭的材質表依序儲存 RGB、金屬度與粗糙度。
    const materialCount = readUint32();
    const materials = [];
    for (let id = 0; id < materialCount; id++) {
      materials.push({
        color: [readFloat32(), readFloat32(), readFloat32()].map(Math.round),
        attr: [Math.round(readFloat32() * 255), Math.round(readFloat32() * 255), id],
      });
    }

    const blockCount = readUint32();
    const blocks = [];
    for (let id = 0; id < blockCount; id++) {
      const group = readUint32();
      const part = readUint32();
      const vertexCount = readUint32();
      const indexCount = readUint32();
      const positions = new Float32Array(vertexCount * 3);
      const normals = new Int8Array(vertexCount * 3);
      const IndexArray = vertexCount < 65535 ? Uint16Array : Uint32Array;
      const indices = new IndexArray(indexCount);
      let materialId;

      // 每個頂點佔 10 bytes：三個 int16 座標、三個 int8 法線分量與材質編號。
      for (let i = 0; i < positions.length; i += 3) {
        for (let axis = 0; axis < 3; axis++) {
          positions[i + axis] = data.getInt16(offset, true) / 2600;
          offset += 2;
        }
        for (let axis = 0; axis < 3; axis++) {
          normals[i + axis] = (data.getInt8(offset++) / 99) * 127;
        }
        materialId = data.getUint8(offset++);
      }

      // 索引是可變長度的 ZigZag 差值，各區塊從 0 開始累加。
      let index = 0;
      for (let i = 0; i < indexCount; i++) {
        let delta = 0;
        let shift = 0;
        let byte;
        do {
          byte = data.getUint8(offset++);
          delta |= (byte & 127) << shift;
          shift += 7;
        } while (byte & 128);
        index += (delta >>> 1) ^ -(delta & 1);
        indices[i] = index;
      }

      // 即使區塊沒有三角形，也要略過對應的頂點陰影資料。
      const shadow = occlusion.subarray(shadowOffset, shadowOffset + vertexCount);
      shadowOffset += vertexCount;
      if (!indexCount) continue;

      const material = materials[materialId];
      blocks.push({
        g: group,
        p: part,
        pos: positions,
        ns: normals,
        ix: indices,
        m: materialId,
        shadow,
        color: material.color,
        attr: material.attr,
        id,
        box: new THREE.Box3().setFromArray(positions),
      });
    }
    return blocks;
  }

  function createAtlas(rgb) {
    const width = 1536;
    const height = 768;
    const rgba = new Uint8Array(width * height * 4);
    for (let src = 0, dest = 0; src < rgb.length; src += 3, dest += 4) {
      rgba[dest] = rgb[src];
      rgba[dest + 1] = rgb[src + 1];
      rgba[dest + 2] = rgb[src + 2];
      rgba[dest + 3] = 255;
    }
    const atlas = new THREE.DataTexture(rgba, width, height, THREE.RGBAFormat);
    atlas.wrapS = THREE.RepeatWrapping;
    atlas.wrapT = THREE.ClampToEdgeWrapping;
    atlas.minFilter = THREE.LinearMipmapLinearFilter;
    atlas.magFilter = THREE.LinearFilter;
    atlas.generateMipmaps = true;
    atlas.needsUpdate = true;
    return atlas;
  }

  const [geometry, occlusion, environment] = await Promise.all([
    decompress(MODEL_GZ),
    decompress(MODEL_AO),
    decompress(MODEL_ENV),
  ]);
  return { blocks: decodeGeometry(geometry, occlusion), atlas: createAtlas(environment) };
}
