// src/components/SaveGeometryModal.jsx
import React, { useEffect, useState } from 'react'


const CREATE_URL = '/api/geometry/CreateWkt' // Backend'in farklıysa değiştir

export default function SaveGeometryModal({
  open,
  onClose,
  mapRef,           // MapView ref
  onToast,          // toaster
  onSaved,          // kayıt sonrası liste tazele
  initialName = '',
  initialWkt  = '',
  geomType    = 'Point', // 'Point' | 'LineString' | 'Polygon'
}) {
  const [name, setName]     = useState(initialName)
  const [wkt, setWkt]       = useState(initialWkt)
  const [saving, setSaving] = useState(false)

  // "Tür" (A/B) – sadece Point için anlamlı
  const [pointTur, setPointTur] = useState('A')

  // güvenli kontrol (küçük/büyük/boşluk vs.)
  const isPoint = String(geomType || '').trim().toLowerCase() === 'point'

  // Modal açıldığında / props değiştiğinde state’i tazele
  useEffect(() => {
    if (!open) return
    setName(initialName || '')
    setWkt(initialWkt || '')
    setPointTur('A') // varsayılan A
  }, [open, initialName, initialWkt, geomType])

  if (!open) return null

  async function handleSave() {
    const trimmedName = (name || '').trim()
    if (!wkt || !geomType) return

    try {
      // 🔒 A/B kuralı – yalnız Point’te kontrol et
      if (isPoint) {
        const check = await mapRef?.current?.validatePointRule?.(wkt, pointTur)
        if (check && check.ok === false && check.code === 'B_LINE_INTERSECT') {
          onToast?.('B türü linestringe eklenemez !')
          return
        }
      }

      setSaving(true)
      const resp = await fetch(CREATE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: trimmedName,
          wkt,
          type: geomType,
          tur: pointTur, // backend’e "tur" olarak gönderiyoruz
        }),
      })
      if (!resp.ok) {
        const t = await resp.text().catch(() => '')
        throw new Error(`${resp.status} ${resp.statusText} ${t}`)
      }

      onToast?.('Geometri başarıyla eklendi !')
      onSaved?.()
      onClose?.()
    } catch (e) {
      onToast?.('Kayıt başarısız: ' + (e.message || 'bilinmeyen hata'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{
      position:'fixed', inset:0, background:'rgba(0,0,0,.45)', zIndex:1000,
      display:'flex', alignItems:'center', justifyContent:'center'
    }}>
      <div style={{
        background:'#0b0f19', color:'#e5e7eb', border:'1px solid #374151',
        borderRadius:12, width:'min(92vw,720px)', boxShadow:'0 20px 48px rgba(0,0,0,.5)'
      }}>
        <div style={{padding:'12px 16px', borderBottom:'1px solid #1f2937', fontWeight:700}}>
          Kaydet
        </div>

        <div style={{padding:'14px 16px'}}>
          <label style={{color:'#9ca3af', fontSize:12, display:'block', marginBottom:6}}>Name</label>
          <input
            value={name}
            onChange={(e)=> setName(e.target.value)}
            placeholder="İsim girin..."
            style={{
              width:'100%', padding:'10px 12px', border:'1px solid #374151', borderRadius:8,
              background:'#111827', color:'#e5e7eb', outline:'none', marginBottom:12
            }}
          />

          <div style={{color:'#9ca3af', fontSize:12, marginBottom:6}}>
            Type: <b style={{color:'#e5e7eb'}}>{geomType}</b>
          </div>

          <textarea
            value={wkt}
            onChange={(e)=> setWkt(e.target.value)}
            rows={3}
            readOnly
            style={{
              width:'100%', padding:'10px 12px', border:'1px solid #374151', borderRadius:8,
              background:'#0b0f19', color:'#e5e7eb', outline:'none',
              fontFamily:'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace'
            }}
          />

          {/* 🟦 TÜR seçimi: her zaman render ediyorum; Point değilse disabled. */}
          <div style={{marginTop:12}}>
            <label style={{color:'#9ca3af', fontSize:12, display:'block', marginBottom:6}}>Tür</label>
            <select
              value={pointTur}
              onChange={(e)=> setPointTur(e.target.value)}
              disabled={!isPoint}
              style={{
                width:'100%', padding:'10px 12px', border:'1px solid #374151', borderRadius:8,
                background: isPoint ? '#111827' : '#1f2937',
                color:'#e5e7eb', outline:'none', cursor: isPoint ? 'pointer' : 'not-allowed',
                opacity: isPoint ? 1 : 0.7
              }}
            >
              {isPoint ? (
                <>
                  <option value="A">A türü</option>
                  <option value="B">B türü</option>
                </>
              ) : (
                <option>— (Sadece Point için)</option>
              )}
            </select>
          </div>
        </div>

        <div style={{
          display:'flex', gap:8, justifyContent:'flex-end',
          padding:'12px 16px', borderTop:'1px solid #1f2937'
        }}>
          <button onClick={onClose}
            style={{
              background:'transparent', color:'#e5e7eb',
              border:'1px solid #374151', borderRadius:8,
              padding:'8px 12px', cursor:'pointer'
            }}>
            İptal
          </button>
          <button onClick={handleSave} disabled={saving}
            style={{
              background:'#2563eb', color:'#fff', border:0, borderRadius:8,
              padding:'8px 12px', cursor:'pointer', opacity:saving?0.7:1
            }}>
            {saving ? 'Kaydediliyor…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}
