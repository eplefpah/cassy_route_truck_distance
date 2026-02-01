
import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { RouteData } from './types';
import { ORSRoutingService } from './services/orsService';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from 'recharts';
import { 
  Truck, Upload, Download, Play, Pause, RefreshCw, CheckCircle, AlertCircle, 
  MapPin, List, PieChart as PieIcon, Settings, Globe
} from 'lucide-react';

const ORIGIN_CITY = "LOIRE SUR RHONE";
const ORIGIN_CP = "69700";
// Délai pour respecter les 40 requêtes/min d'OpenRouteService (1500ms = 40 req/min)
const API_THROTTLE_DELAY = 1600; 

const App: React.FC = () => {
  const [data, setData] = useState<RouteData[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [view, setView] = useState<'table' | 'dashboard'>('table');
  
  // Réf pour éviter les exécutions concurrentes de la boucle
  const processingRef = useRef(false);

  const routingService = useMemo(() => new ORSRoutingService(), []);

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsProcessing(false);
    processingRef.current = false;

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const lines = text.split('\n');
      const parsed: RouteData[] = lines.slice(1)
        .filter(l => l.trim())
        .map((line, idx) => {
          const parts = line.split(';');
          return {
            id: `row-${idx}-${Date.now()}`,
            villeDepart: parts[0] || ORIGIN_CITY,
            cpDepart: parts[1] || ORIGIN_CP,
            villeArrivee: parts[2] || '',
            cpArrivee: parts[3] || '',
            zoneTro: parts[4] || '',
            status: 'pending'
          };
        });
      setData(parsed);
      setCurrentIndex(0);
    };
    reader.readAsText(file);
  };

  const processBatch = useCallback(async () => {
    if (processingRef.current || !isProcessing) return;
    processingRef.current = true;

    // On parcourt les données une par une
    for (let i = 0; i < data.length; i++) {
      // Si l'utilisateur a cliqué sur Pause
      if (!processingRef.current) break;

      const item = data[i];
      
      // On saute ce qui est déjà calculé avec succès
      if (item.status === 'completed' && item.distanceReelle !== undefined) {
        setCurrentIndex(i + 1);
        continue;
      }

      setCurrentIndex(i);

      // Mise à jour visuelle : en cours
      setData(prev => {
        const next = [...prev];
        next[i] = { ...next[i], status: 'processing', error: undefined };
        return next;
      });

      try {
        const searchString = `${item.villeArrivee} ${item.cpArrivee} France`;
        const coords = await routingService.geocode(searchString);

        if (!coords) {
          setData(prev => {
            const next = [...prev];
            next[i] = { ...next[i], status: 'error', error: "Ville non trouvée" };
            return next;
          });
        } else {
          const distance = await routingService.getTruckDistance(coords);
          setData(prev => {
            const next = [...prev];
            if (distance !== null) {
              next[i] = { ...next[i], distanceReelle: distance, status: 'completed' };
            } else {
              next[i] = { ...next[i], status: 'error', error: "Route HGV non trouvée" };
            }
            return next;
          });
        }
      } catch (err) {
        setData(prev => {
          const next = [...prev];
          next[i] = { ...next[i], status: 'error', error: "Limite API ou Connexion" };
          return next;
        });
      }

      // Respect du Rate Limit de l'API (40 requêtes / minute)
      await new Promise(resolve => setTimeout(resolve, API_THROTTLE_DELAY));
    }

    setIsProcessing(false);
    processingRef.current = false;
    setCurrentIndex(data.length);
  }, [isProcessing, data, routingService]);

  useEffect(() => {
    if (isProcessing && !processingRef.current) {
      processBatch();
    }
    if (!isProcessing) {
      processingRef.current = false;
    }
  }, [isProcessing, processBatch]);

  const summaryData = useMemo(() => {
    const ranges = [
      { range: '0-50km', max: 50 },
      { range: '51-100km', max: 100 },
      { range: '101-200km', max: 200 },
      { range: '201-300km', max: 300 },
      { range: '301-500km', max: 500 },
      { range: '500km+', max: Infinity },
    ];

    return ranges.map(r => ({
      range: r.range,
      count: data.filter(d => d.distanceReelle !== undefined && d.distanceReelle <= r.max && (ranges[ranges.indexOf(r)-1]?.max || -1) < d.distanceReelle).length
    }));
  }, [data]);

  const exportCSV = () => {
    const header = "Ville de départ;Code postal;Ville d'arrivée;Code postal;ZONE TRO;Distance réelle 44T (Km)\n";
    const rows = data.map(d => 
      `${d.villeDepart};${d.cpDepart};${d.villeArrivee};${d.cpArrivee};${d.zoneTro};${d.distanceReelle || ''}`
    ).join('\n');
    
    const blob = new Blob(["\uFEFF" + header + rows], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `distances_HGV_44T_${new Date().toISOString().slice(0,10)}.csv`;
    link.click();
  };

  return (
    <div className="flex flex-col min-h-screen font-sans bg-slate-50/50">
      <header className="bg-slate-900 text-white p-4 sticky top-0 z-50 shadow-xl border-b border-blue-500/20">
        <div className="container mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 p-2 rounded-lg shadow-lg shadow-blue-500/20">
              <Truck size={24} className="text-white" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight">LogiRoute <span className="text-blue-400">44T</span></h1>
              <p className="text-[10px] text-slate-400 uppercase font-bold tracking-widest">OpenRouteService Optimized</p>
            </div>
          </div>
          
          <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-xl border border-slate-700/50">
            <button 
              onClick={() => setView('table')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${view === 'table' ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20' : 'text-slate-400 hover:text-white'}`}
            >
              <List size={16} /> Tableur
            </button>
            <button 
              onClick={() => setView('dashboard')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${view === 'dashboard' ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20' : 'text-slate-400 hover:text-white'}`}
            >
              <PieIcon size={16} /> Analyse
            </button>
          </div>

          <div className="flex gap-2">
            <label className="flex items-center gap-2 bg-slate-700 hover:bg-slate-600 px-4 py-2 rounded-lg cursor-pointer transition-all border border-slate-600 text-sm font-black">
              <Upload size={18} />
              <span>Import</span>
              <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
            </label>
            <button 
              onClick={exportCSV}
              disabled={data.length === 0}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-600 px-4 py-2 rounded-lg transition-all shadow-md text-sm font-black"
            >
              <Download size={18} /> Export
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 container mx-auto p-4 md:p-8">
        {data.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-[60vh] text-center">
            <div className="bg-white p-12 rounded-[2.5rem] shadow-2xl border border-slate-100 max-w-xl">
              <div className="w-24 h-24 bg-blue-50 text-blue-600 rounded-3xl flex items-center justify-center mx-auto mb-8 transform rotate-3 shadow-inner">
                <Globe size={48} />
              </div>
              <h2 className="text-3xl font-black text-slate-800 mb-4 tracking-tight">Vérificateur Kilométrique HGV</h2>
              <p className="text-slate-500 mb-10 text-lg leading-relaxed">
                Calculez les distances réelles pour vos <b>camions de 44 tonnes</b>. 
                Respecte les restrictions de gabarit et de tonnage.
              </p>
              <label className="inline-block bg-blue-600 hover:bg-blue-700 text-white px-10 py-5 rounded-2xl font-black cursor-pointer transition-all shadow-xl hover:shadow-blue-200 active:scale-95">
                Importer vos destinations (CSV)
                <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-wrap items-center justify-between gap-6">
              <div className="flex items-center gap-10">
                <div className="flex flex-col">
                  <span className="text-[10px] text-slate-400 font-black uppercase tracking-widest mb-1.5 flex items-center gap-1.5">
                    <RefreshCw size={10} className={isProcessing ? "animate-spin text-blue-500" : ""} />
                    Progression du moteur
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-black text-slate-800 leading-none">{Math.min(currentIndex, data.length)}</span>
                    <span className="text-slate-400 font-bold text-sm tracking-tighter">/ {data.length} villes</span>
                  </div>
                </div>
                <div className="w-64 h-4 bg-slate-100 rounded-full overflow-hidden shadow-inner p-1">
                  <div 
                    className="h-full bg-gradient-to-r from-blue-400 to-blue-600 rounded-full transition-all duration-700 ease-in-out shadow-sm"
                    style={{ width: `${(Math.min(currentIndex, data.length) / data.length) * 100}%` }}
                  />
                </div>
              </div>

              <div className="flex gap-3">
                {!isProcessing ? (
                  <button 
                    onClick={() => setIsProcessing(true)}
                    className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-8 py-4 rounded-2xl font-black transition-all shadow-xl shadow-blue-500/20 active:scale-95 group"
                  >
                    <Play size={20} className="fill-current group-hover:scale-110 transition-transform" /> 
                    {currentIndex > 0 && currentIndex < data.length ? "Reprendre" : "Lancer le calcul"}
                  </button>
                ) : (
                  <button 
                    onClick={() => setIsProcessing(false)}
                    className="flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-white px-8 py-4 rounded-2xl font-black transition-all shadow-xl shadow-amber-500/20 active:scale-95"
                  >
                    <Pause size={20} className="fill-current" /> Suspendre
                  </button>
                )}
                <button 
                  onClick={() => {
                    setIsProcessing(false);
                    processingRef.current = false;
                    setData(data.map(d => ({ ...d, status: 'pending', distanceReelle: undefined, error: undefined })));
                    setCurrentIndex(0);
                  }}
                  className="p-4 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-2xl transition-all border border-slate-100 hover:border-rose-100"
                  title="Tout effacer"
                >
                  <RefreshCw size={22} />
                </button>
              </div>
            </div>

            {view === 'table' ? (
              <div className="bg-white rounded-[2rem] shadow-sm border border-slate-100 overflow-hidden">
                <div className="overflow-x-auto max-h-[60vh] scrollbar-thin scrollbar-thumb-slate-200">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50/80 backdrop-blur sticky top-0 z-10 border-b border-slate-100">
                      <tr>
                        <th className="px-8 py-6 text-[11px] font-black text-slate-400 uppercase tracking-[0.2em]">Origine</th>
                        <th className="px-8 py-6 text-[11px] font-black text-slate-400 uppercase tracking-[0.2em]">Arrivée</th>
                        <th className="px-8 py-6 text-[11px] font-black text-slate-400 uppercase tracking-[0.2em]">C.P.</th>
                        <th className="px-8 py-6 text-[11px] font-black text-slate-400 uppercase tracking-[0.2em]">Zone</th>
                        <th className="px-8 py-6 text-[11px] font-black text-slate-400 uppercase tracking-[0.2em]">Distance (KM)</th>
                        <th className="px-8 py-6 text-[11px] font-black text-slate-400 uppercase tracking-[0.2em]">Statut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {data.map((item) => (
                        <tr key={item.id} className="hover:bg-blue-50/30 transition-colors group">
                          <td className="px-8 py-4">
                            <div className="flex items-center gap-2 text-slate-400 text-[11px] font-bold uppercase">
                              <MapPin size={12} className="text-slate-300" />
                              {item.villeDepart}
                            </div>
                          </td>
                          <td className="px-8 py-4">
                            <span className="text-sm font-black text-slate-700 uppercase tracking-tight">{item.villeArrivee}</span>
                          </td>
                          <td className="px-8 py-4">
                            <span className="font-mono text-xs font-black text-slate-400">{item.cpArrivee}</span>
                          </td>
                          <td className="px-8 py-4 text-xs font-bold text-slate-300">
                            {item.zoneTro || '-'}
                          </td>
                          <td className="px-8 py-4">
                            {item.distanceReelle !== undefined ? (
                              <div className="flex items-center gap-1.5">
                                <span className="text-lg font-black text-blue-600 tracking-tighter">{item.distanceReelle}</span>
                                <span className="text-[10px] font-black text-blue-300 uppercase">km</span>
                              </div>
                            ) : (
                              <span className="text-slate-200 font-bold italic text-xs">calcul en attente...</span>
                            )}
                          </td>
                          <td className="px-8 py-4">
                            <StatusBadge status={item.status} error={item.error} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 bg-white p-10 rounded-[2.5rem] shadow-sm border border-slate-100">
                  <h3 className="text-xl font-black text-slate-800 mb-10 flex items-center gap-3">
                    <PieIcon size={24} className="text-blue-500" /> Distribution Kilométrique
                  </h3>
                  <div className="h-[400px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={summaryData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="range" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 11, fontWeight: 900}} />
                        <YAxis axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 11, fontWeight: 900}} />
                        <Tooltip 
                          cursor={{fill: '#f8fafc'}} 
                          contentStyle={{borderRadius: '24px', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)', padding: '16px', fontWeight: 'bold'}}
                        />
                        <Bar dataKey="count" radius={[12, 12, 0, 0]}>
                          {summaryData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={['#3b82f6', '#2563eb', '#1d4ed8', '#1e40af', '#1e3a8a', '#172554'][index % 6]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="space-y-8">
                  <div className="bg-slate-900 text-white p-10 rounded-[2.5rem] shadow-2xl relative overflow-hidden group border border-slate-800">
                    <div className="absolute top-0 right-0 w-40 h-40 bg-blue-500/10 rounded-full -mr-20 -mt-20 group-hover:scale-125 transition-transform duration-1000"></div>
                    <h4 className="text-slate-400 text-[10px] font-black uppercase mb-8 tracking-[0.2em] flex items-center gap-2">
                      <div className={`w-2 h-2 rounded-full ${isProcessing ? 'bg-blue-500 animate-pulse' : 'bg-slate-600'}`}></div>
                      Moniteur de calcul
                    </h4>
                    <div className="space-y-8">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-400 text-sm font-bold">Villes traitées</span>
                        <span className="text-4xl font-black">{data.filter(d => d.distanceReelle !== undefined).length}</span>
                      </div>
                      <div className="flex justify-between items-center border-t border-slate-800 pt-6">
                        <span className="text-slate-400 text-sm font-bold">Moyenne Dist.</span>
                        <span className="text-4xl font-black text-blue-400">
                          {data.filter(d => d.distanceReelle !== undefined).length > 0 
                            ? (data.reduce((acc, curr) => acc + (curr.distanceReelle || 0), 0) / data.filter(d => d.distanceReelle !== undefined).length).toFixed(1) 
                            : '0'} <span className="text-xs font-black opacity-50 uppercase">km</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100">
                    <h4 className="text-slate-800 font-black mb-6 text-xs flex items-center gap-2 uppercase tracking-widest">
                      <Settings size={18} className="text-blue-500" /> Profil Transporteur
                    </h4>
                    <div className="space-y-4">
                      <div className="flex justify-between text-[11px] border-b border-slate-50 pb-3">
                        <span className="text-slate-400 font-black uppercase tracking-tighter">Profil HGV</span>
                        <span className="font-black text-slate-700 underline decoration-blue-500 decoration-2">Heavy Goods 44T</span>
                      </div>
                      <div className="flex justify-between text-[11px] border-b border-slate-50 pb-3">
                        <span className="text-slate-400 font-black uppercase tracking-tighter">API Latency</span>
                        <span className="font-black text-slate-700">1.6s (Safe Mode)</span>
                      </div>
                      <div className="mt-6 p-5 bg-blue-50/50 rounded-2xl border border-blue-100">
                        <p className="text-[10px] text-blue-800/60 font-black leading-relaxed italic uppercase tracking-tighter">
                          Les distances incluent les contournements obligatoires PL et zones à péage. Idéal pour devis TRO.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="bg-white border-t border-slate-100 py-8 px-8 text-center">
        <div className="container mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-slate-400 text-[10px] font-black uppercase tracking-[0.3em]">
            &copy; 2024 LogiRoute 44T • Engine Version 2.0.4 • ORS-HGV
          </p>
          <div className="flex gap-6 text-slate-300">
            <Globe size={18} className="hover:text-blue-500 transition-colors cursor-pointer" />
            <Truck size={18} className="hover:text-blue-500 transition-colors cursor-pointer" />
          </div>
        </div>
      </footer>
    </div>
  );
};

const StatusBadge: React.FC<{ status: RouteData['status'], error?: string }> = ({ status, error }) => {
  switch (status) {
    case 'completed':
      return (
        <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-[10px] font-black uppercase bg-emerald-50 text-emerald-600 border border-emerald-100">
          <CheckCircle size={12} /> Prêt
        </span>
      );
    case 'processing':
      return (
        <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-[10px] font-black uppercase bg-blue-50 text-blue-600 border border-blue-100 shadow-sm shadow-blue-500/10">
          <RefreshCw size={12} className="animate-spin" /> Analyse...
        </span>
      );
    case 'error':
      return (
        <span 
          title={error}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-[10px] font-black uppercase bg-rose-50 text-rose-600 border border-rose-100 cursor-help animate-pulse"
        >
          <AlertCircle size={12} /> Échec
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-[10px] font-black uppercase bg-slate-50 text-slate-400 border border-slate-100">
          En attente
        </span>
      );
  }
}

export default App;
