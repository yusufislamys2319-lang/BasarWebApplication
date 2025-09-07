// src/App.jsx
import React, { useMemo, useRef, useState } from 'react'
import MapView from './map/MapView'


const CREATE_URL = '/api/geometry/CreateWkt'
const PAGED_URL  = ({page, pageSize, q, mode, sort}) => `/api/geometryquery/Paged?page=${page}&pageSize=${pageSize}&search=${encodeURIComponent(q||'')}&mode=${mode||'name'}&sort=${sort||'id'}`

export default function App() {
  const mapRef = useRef(null)

  // ✅ toast burada: bileşen İÇİNDE olmalı
  const [toast, setToast] = useState(null) // { msg: string } | null
  const showToast = (msg) => {
      setToast({ msg });
      setTimeout(() => setToast(null), 2000); // 2 sn sonra kaybolsun
    };

  // panel açık/kapalı
  const [panelOpen, setPanelOpen] = useState(true)
  
  const [objectMode, setObjectMode] = useState(false)
  const [dirty, setDirty] = useState(false)
  
  // draw & reload
  const [drawType, setDrawType] = useState(null)
  const [reload, setReload] = useState(0)

  // save modal
  const [modalOpen, setModalOpen] = useState(false)
  const [formName, setFormName] = useState('')
  const [formWkt, setFormWkt] = useState('')
  const [formType, setFormType] = useState('')
  const [nameError, setNameError] = useState('')
  const [pointTur, setPointTur] = useState('A')

  // sağ panel listesi (map tümünü getirir, liste sunucu tarafından sayfalı)
  const [items, setItems] = useState([]) // map'ten gelen tüm öğeler (sadece id-name-type)
  const [q, setQ] = useState('')
  const [mode, setMode] = useState('name') // name | type
  const [pageItems, setPageItems] = useState([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(15)
  const [total, setTotal] = useState(0)
  const [sort, setSort] = useState('id')
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  const onDrawEnd = ({ wkt, type }) => {
    setFormWkt(wkt); setFormType(type); setFormName('')
    setModalOpen(true)
    setDrawType(null)
  }

  const filtered = pageItems

  const zoomTo = (id) => {
    mapRef.current?.closePopup?.()
    mapRef.current?.zoomToById?.(id, panelOpen)
  }
  async function handleSave() {
    if (!mapRef.current?.saveEdits) return
    await mapRef.current.saveEdits()
    // başarı tostu MapView içinden de atılıyor; ekstra istersen:
    // showToast('Geometri başarıyla güncellendi !')
  }
  
  
  
  
  

  // --- Sunucu tarafı sayfalama: q/mode/page değişince çek ---
  React.useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const url = PAGED_URL({ page, pageSize, q, mode, sort });
        const res = await fetch(url);
        if (!res.ok) throw new Error('List fetch failed: ' + res.status);
        const json = await res.json();
        if (!alive) return;
        setPageItems(Array.isArray(json?.items) ? json.items : json?.Items || []);
        setTotal(json?.total ?? json?.Total ?? 0);
      } catch (e) {
        console.error('[paged list] error', e);
      }
    }, 300); // küçük debounce
    return () => { alive = false; clearTimeout(t); };
  }, [q, mode, page, pageSize, sort]);

  async function save() {
    // İsim zorunlu
    if (!String(formName || '').trim()) {
      setNameError('İsim zorunlu');
      // küçük uyarı + inputa odak
      try { document.getElementById('name-input')?.focus(); } catch {}
      return;
    } else {
      setNameError('');
    }
    
    // A/B kuralı: sadece POINT için kontrol et
    if (formType === 'Point' && mapRef.current && mapRef.current.validatePointRule) {
      try {
        const vr = await mapRef.current.validatePointRule(formWkt, pointTur)
        if (vr && vr.ok === false && vr.code === 'B_LINE_INTERSECT') {
          setToast({ msg: 'B türü linestringe eklenemez !' })
          setTimeout(() => setToast(null), 2000)
          return
        }
      } catch(e) { /* ignore validation failures */ }
    }
    try {
      const res = await fetch(CREATE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wkt: formWkt, name: formName || null, type: formType || null, pointType: String(pointTur ?? 'A').toLowerCase().trim() })
      })
      if (!res.ok) throw new Error(`Save failed: ${res.status}`)

      setModalOpen(false)
      setFormName('')
      setFormWkt('')
      setFormType('')
      setReload(r => r + 1)

      // ✅ toast bildirimi
      setToast({ msg: 'Geometri başarıyla kaydedildi' })
      setTimeout(() => setToast(null), 2000)
    } catch (e) {
      console.error(e)
      alert('Kaydetme hatası (CORS/URL).')
    }
  }

  const cancelDraw = () => { setDrawType(null); mapRef.current?.closePopup?.() }

  function cancelModal() {
    // modalı kapat ve taslağı temizle
    setModalOpen(false);
    setFormName(''); setFormWkt(''); setFormType('');
    try { mapRef.current?.discardDraft?.(); } catch {}
    setDrawType(null);
    mapRef.current?.closePopup?.();
    showToast('Çizim iptal edildi');
  }

  return (
    <div style={{ position:'relative', height:'100vh', width:'100vw', overflow:'hidden' }}>
      {/* NULL BAR (tam genişlik) */}
      <div style={{
        position:'absolute', top:0, left:0, right:0, height:54,
        display:'flex', alignItems:'center', gap:8,
        padding:'8px 10px', background:'rgba(17,24,39,.85)', color:'#e5e7eb',
        borderBottom:'1px solid #1f2937', zIndex:1000, backdropFilter:'blur(6px)'
      }}>
        <div style={{ fontWeight:700, marginRight:8 }}>Toolbar</div>
        {/* cancel-draw button */}
        { (drawType || modalOpen) && (
          <button
            onClick={() => { 
              setModalOpen(false); 
              setFormName(''); setFormWkt(''); setFormType('');
              try { mapRef.current?.discardDraft?.(); } catch {}
              setDrawType(null); 
              mapRef.current?.closePopup?.();
              showToast('Çizim iptal edildi');
            }}
            style={{ background:'#ef4444', color:'#fff', border:0, borderRadius:8, padding:'8px 12px', marginLeft:8 }}
            title="İptal">
            İptal
          </button>
        )}
        
        <div style={{ display:'flex', gap:6 }}>
          <button
        onClick={() => setObjectMode(v => !v)}
        style={{
          background:'#8b5cf6', color:'#fff', border:0, borderRadius:8,
          padding:'8px 12px', cursor:'pointer', marginLeft:8
        }}>
        Obje işlemleri {objectMode ? '—' : '＋'}
      </button>
      {objectMode && (
        <button
          onClick={handleSave}
          disabled={!dirty}
          style={{
            background: dirty ? '#10b981' : '#065f46',   // aktif/pasif görünüm
            color:'#fff', border:0, borderRadius:8, padding:'8px 12px',
            cursor: dirty ? 'pointer' : 'not-allowed', marginLeft:8, opacity: dirty ? 1 : .7
          }}>
          Save
        </button>
      )}
          <button onClick={()=>setDrawType('Point')} style={btn()}>Add Point</button>
          <button onClick={()=>setDrawType('LineString')} style={btn()}>Add Line</button>
          <button onClick={()=>setDrawType('Polygon')} style={btn()}>Add Polygon</button>
        </div>
        <div style={{ flex:1 }} />
                {/* name error hint */}
                {nameError && <div style={{color:'#ef4444', fontSize:12, marginTop:6}}>{nameError}</div>}
        {drawType && <button onClick={cancelDraw} style={btnGhost()}>Cancel</button>}
        {/* Panel toggle */}
        <button onClick={()=>setPanelOpen(v => !v)} style={btnGhost({marginLeft:8})}>
          {panelOpen ? 'Hide List' : 'Show List'}
        </button>
      </div>

      {/* MAP alanı (toolbar yüksekliği kadar padding-top) */}
      <div style={{ position:'absolute', inset:0, paddingTop:54 }}>
        <MapView
          ref={mapRef}
          panelOpen={panelOpen}
          drawType={drawType}
          onDrawEnd={onDrawEnd}
          reload={reload}
          onFeaturesChange={setItems}
          onToast={showToast}
          objectMode={objectMode}
          onDirtyChange={setDirty}
        />
      </div>

      {/* SAĞ PANEL (map üstünde, aç/kapa) */}
      {panelOpen && (
        <aside style={{
          position:'absolute', top:54, right:0, bottom:0, width:340,
          background:'#0b0f19', color:'#e5e7eb', borderLeft:'1px solid #1f2937',
          display:'flex', flexDirection:'column', zIndex:1100
        }}>
          {/* arama */}
          <div style={{ padding:'12px 12px 8px', borderBottom:'1px solid #1f2937' }}>
            <div style={{ fontWeight:700, marginBottom:8 }}>Geometriler</div>
            <div style={{ display:'flex', gap:8 }}>
              <input
                value={q}
                onChange={e=>{ setQ(e.target.value); setPage(1); }}
                placeholder={mode==='name' ? 'İsme göre ara...' : 'Tipe göre ara...'}
                style={{
                  flex:1, padding:'8px 10px', border:'1px solid #374151', borderRadius:8,
                  background:'#111827', color:'#e5e7eb', outline:'none'
                }}
              />
              <select
                value={mode}
                onChange={e=>{ setMode(e.target.value); setPage(1); }}
                style={{
                  padding:'8px 10px', border:'1px solid #374151', borderRadius:8,
                  background:'#111827', color:'#e5e7eb'
                }}
              >
                <option value="name">Name</option>
                <option value="type">Type</option>
              </select>
            </div>
            <div style={{ marginTop:8, fontSize:12, color:'#9ca3af' }}>
              Toplam: {filtered.length} / {items.length}
            </div>
          </div>

          {/* liste */}
          <div style={{ overflowY:'auto', padding:8 }}>
            {filtered.map(x => (
              <div key={x.id ?? Math.random()} style={{
                border:'1px solid #374151', borderRadius:10, padding:'10px 12px', marginBottom:8,
                background:'#111827', display:'flex', alignItems:'center', gap:10
              }}>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:12, color:'#9ca3af' }}>
                    Id: <b style={{ color:'#e5e7eb' }}>{x.id ?? '—'}</b>
                  </div>
                  <div style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                    <span style={{ color:'#9ca3af' }}>Name: </span><b>{x.name || '(isimsiz)'}</b>
                  </div>
                  <div style={{ fontSize:12, color:'#9ca3af', marginTop:2 }}>
                    Type: <b style={{ color:'#e5e7eb' }}>{x.type}</b>
                  </div>
                </div>
                <button onClick={()=>zoomTo(x.id)} style={btn()}>Zoom</button>
              </div>
            ))}
            {filtered.length === 0 && (
              <div style={{ color:'#9ca3af', fontSize:13, padding:'12px' }}>Sonuç bulunamadı.</div>
            )}

            {/* pagination */}
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'10px 12px', borderTop:'1px solid #1f2937' }}>
              <button onClick={()=> setPage(p => Math.max(1, p-1))} disabled={page<=1}
                style={{ background:'transparent', border:'1px solid #374151', color:'#e5e7eb', borderRadius:8, padding:'6px 10px', cursor: page<=1 ? 'not-allowed' : 'pointer', opacity: page<=1 ? .5 : 1 }}>
                Önceki
              </button>
              <div style={{ fontSize:12, color:'#9ca3af' }}>
                Sayfa {page} / {totalPages} • Toplam: {total}
              </div>
              <button onClick={()=> setPage(p => Math.min(totalPages, p+1))} disabled={page>=totalPages}
                style={{ background:'transparent', border:'1px solid #374151', color:'#e5e7eb', borderRadius:8, padding:'6px 10px', cursor: page>=totalPages ? 'not-allowed' : 'pointer', opacity: page>=totalPages ? .5 : 1 }}>
                Sonraki
              </button>
            </div>

          </div>
        </aside>
      )}

      {/* SAVE MODAL */}
      {modalOpen && (
        <div style={{
          position:'fixed', inset:0, background:'rgba(0,0,0,.45)',
          display:'flex', alignItems:'center', justifyContent:'center', zIndex:2000
        }} onClick={cancelModal}>
          <div onClick={e=>e.stopPropagation()} style={{
            width: Math.min(720, window.innerWidth*0.92),
            background:'#111827', color:'#e5e7eb',
            border:'1px solid #374151', borderRadius:12,
            boxShadow:'0 24px 64px rgba(0,0,0,.6)'
          }}>
            <div style={{
              padding:'12px 16px 10px', borderBottom:'1px solid #374151',
              display:'flex', alignItems:'center', justifyContent:'space-between'
            }}>
              <div style={{ fontWeight:700 }}>Kaydet</div>
              <button onClick={()=>setModalOpen(false)} style={btnGhost()}>×</button>
            </div>
            <div style={{ padding:16, display:'grid', gap:12 }}>
              <div style={{ display:'grid', gap:6 }}>
                <label style={{ color:'#9ca3af', fontSize:12 }}>Name</label>
                <input
                  value={formName} onChange={e=>setFormName(e.target.value)} placeholder="İsim girin…"
                  style={{ padding:'10px 12px', border:`1px solid ${nameError ? '#ef4444' : '#374151'}`, borderRadius:8,
                           background:'#0b0f19', color:'#e5e7eb', outline:'none' }}
                />
              </div>
              <div>
                <div style={{ color:'#9ca3af', fontSize:12, marginBottom:6 }}>
                  Type: <b style={{ color:'#e5e7eb' }}>{formType}</b>
                </div>
                <pre style={{
                  margin:0, background:'#0b0f19', color:'#e5e7eb', border:'1px solid #374151',
                  borderRadius:8, padding:10, maxHeight:180, overflow:'auto',
                  fontFamily:'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas,"Liberation Mono","Courier New",monospace',
                  fontSize:12, whiteSpace:'pre-wrap', wordBreak:'break-word'
                }}>{formWkt}</pre>
              <div style={{ marginTop:12 }}>
                <label style={{ color:'#9ca3af', fontSize:12, display:'block', marginBottom:6 }}>Tür</label>
                <select
                  value={pointTur}
                  onChange={(e)=>setPointTur(e.target.value)}
                  disabled={formType !== 'Point'}
                  style={{ width:'100%', padding:'10px 12px', border:'1px solid #374151', borderRadius:8,
                           background:'#111827', color:'#e5e7eb', outline:'none' }}
                >
                  <option value="A">A türü</option>
                  <option value="B">B türü</option>
                </select>
              </div>
              </div>
              <div style={{ display:'flex', justifyContent:'flex-end', gap:8, marginTop:6 }}>
                <button onClick={cancelModal} style={btnGhost()}>İptal</button>
                <button onClick={save} disabled={!String(formName||"").trim()} style={{...btn(), opacity: !String(formName||"").trim() ? 0.6 : 1, cursor: !String(formName||"").trim() ? "not-allowed" : "pointer"}}>Save</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ✅ TOAST (modalın hemen altında, en dış kapsayıcı kapanmadan önce) */}
      {toast && (
        <div style={{
          position:'fixed', top:16, left:'50%', transform:'translateX(-50%)',
          background:'#111827', color:'#e5e7eb', border:'1px solid #374151',
          borderRadius:8, padding:'10px 14px', boxShadow:'0 16px 48px rgba(0,0,0,.45)',
          zIndex:3000,
          minWidth: 260,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <span style={{ lineHeight: 1 }}>{toast.msg}</span>

          
          {/* ikon: iki özel mesaj için kırmızı çarpı, diğer tüm durumlarda yeşil tik */}
          {(() => {
            const m = String(toast?.msg || "");
            const norm = m.toLocaleLowerCase('tr');
            const isErrorToast =
              norm.includes('b türü linestringe eklenemez') ||
              norm.includes('b noktası üzerinden hat çizilemez');
            if (isErrorToast) {
              return (
                <span
                  style={{
                    marginLeft: 12,
                    marginRight: -2,
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    background: '#ef4444',            // red-500
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 0 0 2px #7f1d1d inset', // red-900 (iç çizgi)
                  }}
                  aria-hidden
                >
                  {/* beyaz çarpı */}
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 20 20"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path d="M6 6L14 14M14 6L6 14" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </span>
              );
            }
            // default: yeşil tik
            return (
              <span
                 style={{
                  marginLeft: 12,
                  marginRight: -2,
                  width: 20,
                  height: 20,
                  borderRadius: '50%',
                  background: '#10b981',            // emerald-500
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 0 0 2px #064e3b inset', // koyu iç çizgi
                }}
                aria-hidden
              >
                {/* beyaz check işareti */}
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 20 20"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path d="M5 10.5L8.5 14L15 7.5" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            );
          })()}
          </div>
        </div>
      )}
    </div>
  )
}

function btn(extra={}) {
  return { background:'#2563eb', color:'#fff', border:0, borderRadius:8, padding:'8px 12px', cursor:'pointer', ...extra }
}
function btnGhost(extra={}) {
  return { background:'transparent', color:'#e5e7eb', border:'1px solid #374151', borderRadius:8, padding:'8px 12px', cursor:'pointer', ...extra }
}
