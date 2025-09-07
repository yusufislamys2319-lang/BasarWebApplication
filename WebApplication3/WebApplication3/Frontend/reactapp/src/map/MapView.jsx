// src/map/MapView.jsx
import React, { useEffect, useRef, forwardRef, useImperativeHandle } from 'react'
import 'ol/ol.css'
import OlMap from 'ol/Map.js'
import View from 'ol/View.js'
import TileLayer from 'ol/layer/Tile.js'
import OSM from 'ol/source/OSM.js'
import VectorSource from 'ol/source/Vector.js'
import VectorLayer from 'ol/layer/Vector.js'
import Draw from 'ol/interaction/Draw.js'
import Overlay from 'ol/Overlay.js'
import Modify from 'ol/interaction/Modify.js'
import Translate from 'ol/interaction/Translate.js'
import { fromLonLat } from 'ol/proj.js'
import WKT from 'ol/format/WKT.js'
import { Style, Stroke, Fill, Icon } from 'ol/style.js'
import SaveGeometryModal from '../components/SaveGeometryModal.jsx'

// Ölçekleme/transform için ol-ext
import 'ol-ext/dist/ol-ext.css'
import Transform from 'ol-ext/interaction/Transform'
import { altKeyOnly } from 'ol/events/condition.js'

const LIST_URL   = '/api/geometryquery/AllForMap'
const DELETE_URL = (id) => `/api/geometry/DeleteByIdOnly/Delete/${id}`
const UPDATE_URL = (id) => `/api/geometry/UpdateWkt/${id}`

const PIN_IMG_WH = [24, 24]
const PIN_PIXELS = 24
const PIN_SCALE  = PIN_PIXELS / PIN_IMG_WH[0]

// WKT min düzeltme
function sanitizeWkt(wkt) {
  if (!wkt) return wkt
  const m = wkt.match(/^POINT\s*(Z|ZM)?\s*\(\s*([^,\s()]+)\s*,\s*([^,\s()]+)\s*\)\s*$/i)
  if (m) return `POINT${m[1] ? ' ' + m[1] : ''}(${m[2]} ${m[3]})`
  return wkt
}
const esc = (s='') => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))

// Stil
const styleFn = (feature) => {
  const t = feature.getGeometry().getType()
  if (t === 'Point' || t === 'MultiPoint') {
    return new Style({
      image: new Icon({ src: '/pin.png', imgSize: PIN_IMG_WH, scale: PIN_SCALE, anchor: [0.5, 1] }),
      zIndex: 1000
    })
  }
  if (t === 'LineString' || t === 'MultiLineString') {
    return new Style({ stroke: new Stroke({ color: '#2563eb', width: 3 }) })
  }
  return new Style({
    stroke: new Stroke({ color: '#2563eb', width: 2 }),
    fill: new Fill({ color: 'rgba(37,99,235,0.12)' })
  })
}

// Nokta-çizgi toleransı
const LINE_INTERSECT_EPS_M = 1000
const _dist = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1])

// -------- A/B türünü yakalamak için yardımcılar (YENİ) ----------
function coalesce(...vals) {
  for (const v of vals) if (v !== null && v !== undefined) return v
  return null
}
function normalizePointKind(raw) {
  if (raw == null) return null
  const v  = String(raw).trim()
  const up = v.toUpperCase()
  if (up === 'A' || up === 'B') return up
  // olası farklı gönderimler
  if (up === '1' || up === 'A TİPİ' || up === 'A TIPI' || up === 'A_TYPE' || up === 'A TYPE' || up === 'ATYPE' || up === 'A_TIP') return 'A'
  if (up === '2' || up === 'B TİPİ' || up === 'B TIPI' || up === 'B_TYPE' || up === 'B TYPE' || up === 'BTYPE' || up === 'B_TIP') return 'B'
  return null
}
// ---------------------------------------------------------------

const MapView = forwardRef(function MapView(
  { panelOpen = false, drawType, onDrawEnd, reload, onFeaturesChange, onToast, objectMode = false, onDirtyChange },
  ref
) {
  const mapRef          = useRef(null)
  const vectorSourceRef = useRef(null)
  const vectorLayerRef  = useRef(null)
  const drawRef         = useRef(null)
  const lastDraftRef    = useRef(null)
  const wktFmt          = useRef(new WKT())
  const popupElRef      = useRef(null)
  const overlayRef      = useRef(null)

  // obje modu etkileşimleri
  const modifyRef       = useRef(null)
  const translateRef    = useRef(null)
  const transformRef    = useRef(null)

  // durum bayrakları
  const isDrawingRef     = useRef(false)
  const suppressClickRef = useRef(false)

  // obje modu için snapshot ve değişiklik izleme
  const originalWktsRef = useRef(new Map()) // id -> wkt
  const changedIdsRef   = useRef(new Set()) // değişen id’ler
  const dirtyRef        = useRef(false)

  // id -> feature sözlüğü
  const idIndexRef = useRef(new Map())

  // popup handler’larında güncel obje modu değerini okumak için
  const objectModeRef = useRef(false)
  useEffect(() => { objectModeRef.current = objectMode }, [objectMode])

  // ---------- yardımcılar ----------
  const setDirty = (v) => { dirtyRef.current = v; onDirtyChange?.(v) }
  const ensureEditCaches = () => {
    if (!(originalWktsRef.current instanceof Map)) originalWktsRef.current = new Map()
    if (!(changedIdsRef.current   instanceof Set)) changedIdsRef.current   = new Set()
  }
  const resetEditCaches = () => { originalWktsRef.current = new Map(); changedIdsRef.current = new Set() }
  const currentWktOf = (f) => {
    const g4326 = f.getGeometry().clone().transform('EPSG:3857', 'EPSG:4326')
    return wktFmt.current.writeGeometry(g4326)
  }
  const minDistanceToAnyLine = (coord3857) => {
    const src = vectorSourceRef.current
    if (!src) return { hasLine:false, minDist:Infinity }
    let hasLine = false, minDist = Infinity
    src.getFeatures().forEach(f => {
      const g = f.getGeometry()
      const t = g.getType()
      if (t === 'LineString' || t === 'MultiLineString') {
        hasLine = true
        const closest = g.getClosestPoint(coord3857)
        const d = _dist(coord3857, closest)
        if (d < minDist) minDist = d
      }
    })
    return { hasLine, minDist }
  }

  // ---------- dış API ----------
  useImperativeHandle(ref, () => ({
    discardDraft: () => { try { const f = lastDraftRef.current; if (f && vectorSourceRef.current) { vectorSourceRef.current.removeFeature(f); } lastDraftRef.current = null; return true; } catch { return false; } },
    zoomToById: (id, withRightPanel = true) => {
      const f = idIndexRef.current.get(id)
      if (!f || !mapRef.current) return false
      const g = f.getGeometry()
      if (g.getType() === 'Point') {
        mapRef.current.getView().animate({ center: g.getCoordinates(), zoom: 13, duration: 400 })
      } else {
        const padRight = withRightPanel ? 340 : 60
        mapRef.current.getView().fit(g.getExtent(), { padding: [60, padRight, 60, 60], duration: 400, maxZoom: 14 })
      }
      return true
    },
    closePopup: () => overlayRef.current?.setPosition(undefined),

    // toplu kayıt
    saveEdits: async () => {
      if (!dirtyRef.current) return true
      ensureEditCaches()

      const feats = vectorSourceRef.current.getFeatures()
      const id2feat = new Map(feats.map(f => [f.get('id'), f]))
      const changed = [...changedIdsRef.current].filter(id => id != null && id2feat.has(id))

      const fail = []
      for (const id of changed) {
        const f    = id2feat.get(id)
        const wkt  = currentWktOf(f)
        const name = f.get('name') || null
        const ptKind = String(f?.get('ptKind') ?? 'A').toLowerCase();
        try {
          const res = await fetch(UPDATE_URL(id), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ wkt, name, pointType: ptKind })
          })
          if (!res.ok) {
            const t = await res.text().catch(() => '')
            throw new Error(`${res.status} ${res.statusText} ${t}`)
          }
        } catch (e) {
          fail.push({ id, error: String(e) })
        }
      }

      if (fail.length === 0) {
        setDirty(false)
        resetEditCaches()
        await loadFromDb()
        onToast?.('Geometri başarıyla güncellendi !')
        return true
      } else {
        alert(`Bazı kayıtlar güncellenemedi (${fail.length}/${changed.length}).`)
        return false
      }
    },

    // A/B tipi nokta kuralı
    validatePointRule: (wktString, kind /* 'A' | 'B' */) => {
      try {
        const geom3857 = wktFmt.current.readGeometry(wktString, {
          dataProjection: 'EPSG:4326',
          featureProjection: 'EPSG:3857'
        })
        if (geom3857.getType() !== 'Point') return { ok: true }

        const coord = geom3857.getCoordinates()
        const { hasLine, minDist } = minDistanceToAnyLine(coord)

        if (!hasLine || minDist > LINE_INTERSECT_EPS_M) return { ok: true }
        if (kind === 'B') return { ok: false, code: 'B_LINE_INTERSECT' }
        return { ok: true }
      } catch {
        return { ok: true }
      }
    }
  }))

  // ---------- backend yardımcıları ----------
  async function deleteById(id) {
    if (id == null) return { ok: false, error: 'Id yok' }
    try {
      const res = await fetch(DELETE_URL(id), { method: 'DELETE', credentials: 'include' })
      if (!res.ok) {
        const t = await res.text().catch(() => '')
        throw new Error(`Delete failed: ${res.status} ${res.statusText} ${t}`)
      }
      return { ok: true }
    } catch (e) {
      console.error('[DELETE] hata:', e)
      return { ok: false, error: e.message || String(e) }
    }
  }

  async function updateName(id, newName, currentWkt) {
    try {
      const f = idIndexRef.current.get(id);
      const ptKind = String(f?.get('ptKind') ?? 'A').toLowerCase();
      const res = await fetch(UPDATE_URL(id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ wkt: currentWkt, name: newName ?? null, pointType: ptKind })
      })
      if (!res.ok) {
        const t = await res.text().catch(() => '')
        throw new Error(`Update failed: ${res.status} ${res.statusText} ${t}`)
      }
      return { ok: true, json: await res.json().catch(() => null) }
    } catch (e) {
      console.error('[UPDATE] hata:', e)
      return { ok:false, error: e.message || String(e) }
    }
  }

  async function loadFromDb() {
    try {
      const res = await fetch(LIST_URL)
      if (!res.ok) throw new Error(`List failed: ${res.status} ${res.statusText}`)

      const json  = await res.json()
      const items = Array.isArray(json) ? json : (Array.isArray(json?.data) ? json.data : [])

      vectorSourceRef.current?.clear()
      idIndexRef.current = new Map()

      const feats = []
      const simpleItems = []

      let firstPointLogged = false

      for (const x of items) {
        const w = (x.wkt || x.Wkt || '').trim()
        if (!w) continue
        const clean = sanitizeWkt(w)
        try {
          const f = wktFmt.current.readFeature(clean, {
            dataProjection: 'EPSG:4326',
            featureProjection: 'EPSG:3857',
          })

          const type = x.type || x.Type || f.getGeometry().getType()
          const id   = x.id ?? x.Id ?? null
          const name = x.name ?? x.Name ?? ''

          // ----- A/B "tür" alanını olabildiğince çok yerden oku (YENİ) -----
          let kindRaw = coalesce(
            x.ptKind, x.PtKind,
            x.pointType, x.PointType,
            x.point_type, x.Point_type,
            x.pointTypeId, x.PointTypeId, x.point_type_id, x.Point_type_id,
            x.tur, x.Tur, x.turId, x.TurId,
            x.kind, x.Kind,
            x.pointKind, x.PointKind
          )

          // nested object destekle (örn: { name:'A', id:1 })
          const kt = x.pointType || x.PointType
          if (kindRaw == null && kt && typeof kt === 'object') {
            kindRaw = coalesce(kt.name, kt.Name, kt.title, kt.Title, kt.code, kt.Code, kt.id, kt.Id)
          }

          const kind = normalizePointKind(kindRaw) // 'A' | 'B' | null
          // --------------------------------------------------------------------

          f.set('id', id); f.set('name', name); f.set('type', type); f.set('wkt', clean); f.set('ptKind', kind)
          feats.push(f)
          if (id != null) idIndexRef.current.set(id, f)
          simpleItems.push({ id, name, type, ptKind: kind })

          // Tür bulunamadıysa teşhis için ilk Point kaydını console'a dök
          if (!firstPointLogged && (type === 'Point' || f.getGeometry().getType() === 'Point') && kind == null) {
            firstPointLogged = true
            // eslint-disable-next-line no-console
            console.debug('[MapView] Point kaydında tür alanı bulunamadı, gelen alanlar:', x)
          }
        } catch (e) {
          console.warn('Invalid WKT skipped:', w, e)
        }
      }

      vectorSourceRef.current.addFeatures(feats)
      onFeaturesChange?.(simpleItems)

      if (feats.length > 0) {
        const extent = vectorSourceRef.current.getExtent()
        const padRight = panelOpen ? 340 : 60
        mapRef.current.getView().fit(extent, { padding: [60, padRight, 60, 60], maxZoom: 12, duration: 400 })
      }
    } catch (e) {
      console.error('LoadFromDb error:', e)
    }
  }

  // ---------- ilk kurulum ----------
  useEffect(() => {
    vectorSourceRef.current = new VectorSource()
    vectorLayerRef.current = new VectorLayer({
      source: vectorSourceRef.current,
      style: styleFn,
      declutter: true
    })

    mapRef.current = new OlMap({
      target: 'map',
      layers: [
        new TileLayer({ source: new OSM() }),
        vectorLayerRef.current
      ],
      view: new View({ center: fromLonLat([35, 39]), zoom: 6 })
    })

    loadFromDb()
    return () => mapRef.current?.setTarget(undefined)
  }, [])

  // ---------- popup ----------
  useEffect(() => {
    if (!mapRef.current || overlayRef.current) return
    overlayRef.current = new Overlay({
      element: popupElRef.current,
      positioning: 'bottom-center',
      offset: [0, -12],
      stopEvent: true
    })
    mapRef.current.addOverlay(overlayRef.current)

    mapRef.current.on('singleclick', (evt) => {
      if (isDrawingRef.current || suppressClickRef.current || drawRef.current) return
      if (objectModeRef.current) return

      const feature = mapRef.current.forEachFeatureAtPixel(evt.pixel, f => f)
      if (!feature) { overlayRef.current.setPosition(undefined); return }

      const id   = feature.get('id')
      const name = feature.get('name') || '(isimsiz)'
      const type = feature.get('type') || feature.getGeometry().getType()
      let wkt    = feature.get('wkt')
      if (!wkt) {
        const g4326 = feature.getGeometry().clone().transform('EPSG:3857', 'EPSG:4326')
        wkt = wktFmt.current.writeGeometry(g4326)
      }

      // YENİ: okunan değeri normalize et (her ihtimale karşı)
      const ptKind = normalizePointKind(
        feature.get('ptKind') ?? feature.get('pointType') ?? feature.get('tur') ?? feature.get('kind') ?? null
      )

      popupElRef.current.innerHTML = `
  <div style="position:relative;background:#111827;color:#e5e7eb;border:1px solid #374151;border-radius:12px;
              width:min(92vw,720px);box-shadow:0 20px 48px rgba(0,0,0,.45);
              font:13px/1.45 system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif">
    <div style="padding:12px 16px 10px;padding-right:44px;
                display:grid;grid-template-columns:max-content 1fr max-content;column-gap:16px;
                align-items:center;border-bottom:2px solid #374151;">
      <div style="white-space:nowrap;"><span style="color:#9ca3af;">Id:</span> <strong>${esc(id ?? '—')}</strong></div>
      <div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${esc(name)}">
        <span style="color:#9ca3af;">Name:</span> <strong>"${esc(name)}"</strong>
        ${type === 'Point'
          ? `&nbsp;&nbsp;<span style="color:#9ca3af;">Tür:</span> <strong>"${esc(ptKind ?? '—')}"</strong>`
          : ''}
      </div>
      <div style="white-space:nowrap;"><span style="color:#9ca3af;">Tip:</span> <strong>"${esc(type)}"</strong></div>
      <button data-close style="position:absolute;top:8px;right:8px;background:transparent;border:0;color:#9ca3af;
              font-size:18px;line-height:18px;padding:2px 6px;cursor:pointer;border-radius:6px" title="Kapat">×</button>
    </div>
    <div style="padding:12px 16px;">
      <div style="font-weight:600;margin-bottom:6px">Wkt:</div>
      <pre style="margin:0;background:#0b0f19;color:#e5e7eb;border:1px solid #374151;border-radius:8px;padding:10px;
                  max-height:160px;overflow:auto;font-family:ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas,'Liberation Mono','Courier New',monospace;
                  font-size:12px;white-space:pre-wrap;word-break:break-word;">${esc(wkt)}</pre>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-top:1px solid #374151;">
      <div style="color:#9ca3af;font-size:12px;">Seçili geometriyi silmek geri alınamaz.</div>
      <div>
        <button data-edit
                style="background:#374151;color:#fff;border:0;border-radius:8px;padding:8px 12px;cursor:pointer;margin-right:8px">Güncelle</button>
        <button data-delete style="background:#dc2626;color:#fff;border:0;border-radius:8px;padding:8px 12px;cursor:pointer">Sil</button>
      </div>
    </div>
  </div>`

      popupElRef.current.querySelector('[data-close]')?.addEventListener('click', () => {
        overlayRef.current.setPosition(undefined)
      })

      // isim güncelle
      const editBtn = popupElRef.current.querySelector('[data-edit]')
      if (editBtn && id != null) {
        editBtn.addEventListener('click', () => {
          const modal = document.createElement('div')
          modal.style.cssText = 'position:absolute;inset:0;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;border-radius:12px;'
          modal.innerHTML = `
            <div style="background:#0b0f19;color:#e5e7eb;border:1px solid #374151;border-radius:12px;min-width:360px;max-width:92vw;box-shadow:0 12px 36px rgba(0,0,0,.5)">
              <div style="padding:12px 16px;border-bottom:1px solid #1f2937;font-weight:600">İsmi Güncelle</div>
              <div style="padding:14px 16px;">
                <label style="color:#9ca3af;font-size:12px;display:block;margin-bottom:6px">Yeni İsim</label>
                <input data-name value="${esc(name)}"
                       style="width:100%;padding:10px 12px;border:1px solid #374151;border-radius:8px;background:#111827;color:#e5e7eb;outline:none" />
              </div>
              <div style="display:flex;gap:8px;justify-content:flex-end;padding:12px 16px;border-top:1px solid #1f2937">
                <button data-cancel style="background:transparent;color:#e5e7eb;border:1px solid #374151;border-radius:8px;padding:8px 12px;cursor:pointer">Vazgeç</button>
                <button data-save style="background:#2563eb;color:#fff;border:0;border-radius:8px;padding:8px 12px;cursor:pointer">Kaydet</button>
              </div>
            </div>`
          popupElRef.current.appendChild(modal)

          const input  = modal.querySelector('[data-name]')
          const cancel = modal.querySelector('[data-cancel]')
          const save   = modal.querySelector('[data-save]')

          cancel.addEventListener('click', () => { modal.remove() })
          save.addEventListener('click', async () => {
            const newName = String(input.value || '').trim()
            if (newName.length > 150) { alert('İsim 150 karakteri aşamaz.'); return }
            save.disabled = true; save.textContent = 'Kaydediliyor…'
            const ok = await updateName(id, newName, wkt)
            if (ok.ok) {
              modal.remove()
              overlayRef.current.setPosition(undefined)
              await loadFromDb()
              onToast?.('İsim başarıyla güncellendi !')
            } else {
              save.disabled = false; save.textContent = 'Kaydet'
              alert('Güncelleme başarısız: ' + (ok.error || 'bilinmeyen hata'))
            }
          })
        })
      }

      // sil
      const delBtn = popupElRef.current.querySelector('[data-delete]')
      if (delBtn) {
        if (id == null) {
          delBtn.disabled = true
          delBtn.title = 'Bu nesnenin id bilgisi yok'
          delBtn.style.opacity = 0.6
          delBtn.style.cursor = 'not-allowed'
        } else {
          delBtn.addEventListener('click', async () => {
            const prevText = delBtn.textContent
            delBtn.textContent = 'Siliniyor…'
            delBtn.disabled = true
            const ok = await deleteById(id)
            if (ok.ok) {
              overlayRef.current.setPosition(undefined)
              await loadFromDb()
              onToast?.('Geometri başarıyla silindi!')
            } else {
              delBtn.textContent = prevText
              delBtn.disabled = false
              alert('Silme başarısız: ' + (ok.error || 'bilinmeyen hata'))
            }
          })
        }
      }

      overlayRef.current.setPosition(evt.coordinate)
    })
  }, [])

  useEffect(() => { if (reload > 0) loadFromDb() }, [reload])

  // ---------- çizim ----------
  useEffect(() => {
    if (!mapRef.current) return
    if (drawRef.current) { mapRef.current.removeInteraction(drawRef.current); drawRef.current = null }
    if (!drawType || objectMode) { isDrawingRef.current = false; return }

    isDrawingRef.current = true
    overlayRef.current?.setPosition(undefined)

    const opts = { source: vectorSourceRef.current, type: drawType, style: styleFn }
    if (drawType === 'LineString') opts.maxPoints = 6
    if (drawType === 'Polygon')    opts.maxPoints = 6

    drawRef.current = new Draw(opts)
    drawRef.current.on('drawstart', () => {
      isDrawingRef.current = true
      overlayRef.current?.setPosition(undefined)
    })
    drawRef.current.on('drawend', (evt) => {
      
      // -- KURAL: B noktasının ÜZERİNDEN hat çizilemez
      try {
        const g = evt.feature.getGeometry(); // EPSG:3857
        const t = g.getType();
        if (t === 'LineString' || t === 'MultiLineString') {
          const srcVec = vectorSourceRef.current;
          if (srcVec) {
            let violates = false;
            srcVec.getFeatures().forEach(f => {
              if (violates) return;
              const gg = f.getGeometry();
              const tt = gg.getType();
              // sadece B tipindeki noktalar
              const k = String(f?.get('ptKind') ?? '').toUpperCase();
              if ((tt === 'Point' || tt === 'MultiPoint') && k === 'B') {
                const pt = gg.getCoordinates();
                const cp = g.getClosestPoint(pt);
                const d  = _dist(pt, cp); // metre cinsinden (EPSG:3857)
                if (d <= LINE_INTERSECT_EPS_M) violates = true;
              }
            });
            if (violates) {
              // yeni çizilen hattı iptal et
              vectorSourceRef.current.removeFeature(evt.feature);
              onToast?.('B noktası üzerinden hat çizilemez !');
              isDrawingRef.current = false;
              overlayRef.current?.setPosition(undefined);
              suppressClickRef.current = true;
              setTimeout(() => { suppressClickRef.current = false }, 250);
              return; // çizimi iptal et
            }
          }
        }
      } catch {}
    isDrawingRef.current = false
      overlayRef.current?.setPosition(undefined)
      suppressClickRef.current = true
      setTimeout(() => { suppressClickRef.current = false }, 250)
      const g4326 = evt.feature.getGeometry().clone().transform('EPSG:3857', 'EPSG:4326')
      const wkt = new WKT().writeGeometry(g4326)
      evt.feature.set('wkt', wkt)
      lastDraftRef.current = evt.feature
      onDrawEnd?.({ wkt, type: g4326.getType() })
    })
    mapRef.current.addInteraction(drawRef.current)
  }, [drawType, onDrawEnd, objectMode])

  // ---------- obje modu: Modify + (Alt ile) Translate + Transform ----------
  useEffect(() => {
    if (!mapRef.current || !vectorSourceRef.current) return

    ensureEditCaches()
    const source   = vectorSourceRef.current
    const features = source.getFeatures()

    const removeEdits = () => {
      if (modifyRef.current)    { mapRef.current.removeInteraction(modifyRef.current);    modifyRef.current = null }
      if (translateRef.current) { mapRef.current.removeInteraction(translateRef.current); translateRef.current = null }
      if (transformRef.current) { mapRef.current.removeInteraction(transformRef.current); transformRef.current = null }
    }

    if (objectMode) {
      resetEditCaches()
      for (const f of features) {
        const id = f.get('id')
        if (id != null) originalWktsRef.current.set(id, currentWktOf(f))
      }
      setDirty(false)

      // 1) Vertex edit
      modifyRef.current = new Modify({ source })
      modifyRef.current.on('modifyend', (ev) => {
        ev.features.forEach(f => {
          const id = f.get('id')
          if (id != null) {
            f.set('wkt', currentWktOf(f))
            changedIdsRef.current.add(id)
          }
        })
        setDirty(true)
      })
      mapRef.current.addInteraction(modifyRef.current)

      // 2) Taşıma – Alt tuşu ile
      translateRef.current = new Translate({
        layers: [vectorLayerRef.current],
        hitTolerance: 8,
        condition: altKeyOnly
      })
      translateRef.current.on('translateend', (ev) => {
        const moved = ev.features && typeof ev.features.forEach === 'function'
          ? ev.features
          : { forEach: (fn) => (ev.features || []).forEach(fn) }
        moved.forEach((f) => {
          const id = f.get('id')
          if (id != null) {
            f.set('wkt', currentWktOf(f))
            changedIdsRef.current.add(id)
          }
        })
        setDirty(true)
      })
      mapRef.current.addInteraction(translateRef.current)

      // 3) Ölçekleme / büyüt-küçült
      transformRef.current = new Transform({
        features: vectorSourceRef.current.getFeaturesCollection(),
        translate: true,
        scale: true,
        rotate: false,
        keepAspectRatio: true,
        hitTolerance: 10
      })
      transformRef.current.on('transformend', (ev) => {
        const feats = ev.features && typeof ev.features.forEach === 'function'
          ? ev.features
          : (ev.feature ? [ev.feature] : [])
        feats.forEach(f => {
          const id = f.get('id')
          if (id != null){
            f.set('wkt', currentWktOf(f))
            changedIdsRef.current.add(id)
          }
        })
        setDirty(true)
      })
      mapRef.current.addInteraction(transformRef.current)
    } else {
      // mod kapandı → kaydedilmediyse geri al (server’dan tazele)
      removeEdits()
      if (dirtyRef.current) {
        loadFromDb()
        setDirty(false)
      }
    }
  }, [objectMode])

  return (
    <>
      <div id="map" className="map" style={{ width:'100%', height:'100vh' }} />
      <div ref={popupElRef} />
    </>
  )
})

export default MapView
