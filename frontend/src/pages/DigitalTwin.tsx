import React, { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchLocations } from '../api/locationApi';
import { fetchCurrentCrowd } from '../api/crowdApi';
import { fetchAlerts } from '../api/alertApi';
import { 
  Map as MapIcon, Eye, Layers, ShieldAlert, AlertTriangle, 
  Users, CheckCircle2, RefreshCw, Info, Landmark 
} from 'lucide-react';

declare const Cesium: any;

export const DigitalTwin: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectedLoc, setSelectedLoc] = useState<any | null>(null);
  const [activeLayer, setActiveLayer] = useState<string>('current'); // current, predicted, congestion, alerts
  const [cesiumLoaded, setCesiumLoaded] = useState<boolean>(false);
  const [viewer, setViewer] = useState<any | null>(null);

  // Queries
  const { data: locations, isLoading: locLoading } = useQuery({
    queryKey: ['twinLocations'],
    queryFn: fetchLocations,
  });

  const { data: crowdData } = useQuery({
    queryKey: ['twinCrowd'],
    queryFn: fetchCurrentCrowd,
    refetchInterval: 15000,
  });

  const { data: alerts } = useQuery({
    queryKey: ['twinAlerts'],
    queryFn: fetchAlerts,
  });

  // Check if Cesium CDN script loaded
  useEffect(() => {
    if (typeof Cesium !== 'undefined') {
      setCesiumLoaded(true);
    }
  }, []);

  // Initialize Cesium Viewer
  useEffect(() => {
    if (!cesiumLoaded || !containerRef.current || viewer || !locations) return;

    try {
      // Set Ion Token if available
      const token = (import.meta as any).env.VITE_CESIUM_TOKEN || '';
      if (token && token !== 'placeholder_cesium_token') {
        Cesium.Ion.defaultAccessToken = token;
      }

      // Initialize viewer near Tirumala coordinates
      const tViewer = new Cesium.Viewer(containerRef.current, {
        terrainProvider: Cesium.createWorldTerrain ? Cesium.createWorldTerrain() : undefined,
        animation: false,
        timeline: false,
        navigationHelpButton: false,
        sceneModePicker: true,
        baseLayerPicker: true,
        geocoder: false,
        homeButton: false,
        infoBox: false,
      });

      // Fly to Tirumala temple
      const centerLat = 13.6833;
      const centerLon = 79.3500;
      tViewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(centerLon, centerLat, 1500.0),
        orientation: {
          heading: Cesium.Math.toRadians(0.0),
          pitch: Cesium.Math.toRadians(-45.0),
          roll: 0.0
        }
      });

      setViewer(tViewer);

      // Clean up on unmount
      return () => {
        if (tViewer && !tViewer.isDestroyed()) {
          tViewer.destroy();
        }
      };
    } catch (e) {
      console.error("Error creating Cesium viewer:", e);
    }
  }, [cesiumLoaded, locations]);

  // Update Entity Pins on Cesium Map based on Active Layer
  useEffect(() => {
    if (!viewer || !locations) return;

    viewer.entities.removeAll();

    // Map location ID to active crowd details
    const crowdMap = new Map();
    crowdData?.forEach((c: any) => {
      crowdMap.set(c.location_id, c);
    });

    locations.forEach((loc: any) => {
      const crowd = crowdMap.get(loc.id) || { crowd_count: 350, occupancy_percent: 30 };
      const occupancy = crowd.occupancy_percent;

      // Color mapping based on occupancy ratio
      let pinColor = Cesium.Color.DARKGREEN;
      let labelText = `${loc.name}\n(LOW)`;

      if (occupancy >= 90) {
        pinColor = Cesium.Color.RED;
        labelText = `${loc.name}\n(CRITICAL)`;
      } else if (occupancy >= 70) {
        pinColor = Cesium.Color.ORANGE;
        labelText = `${loc.name}\n(HIGH)`;
      } else if (occupancy >= 50) {
        pinColor = Cesium.Color.YELLOW;
        labelText = `${loc.name}\n(MEDIUM)`;
      }

      // Add pin entity
      const entity = viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(loc.longitude, loc.latitude, 20.0),
        point: {
          pixelSize: 15,
          color: pinColor,
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2,
          heightReference: Cesium.HeightReference.RELATIVE_TO_GROUND
        },
        label: {
          text: labelText,
          font: '10px Outfit, sans-serif',
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          outlineWidth: 2,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -12),
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.BLACK
        },
        properties: loc
      });

      // Fly to entity / select when double clicked
      viewer.screenSpaceEventHandler.setInputAction((click: any) => {
        const pickedObject = viewer.scene.pick(click.position);
        if (Cesium.defined(pickedObject) && pickedObject.id === entity) {
          setSelectedLoc({
            ...loc,
            crowd_count: crowd.crowd_count,
            occupancy_percent: crowd.occupancy_percent
          });
        }
      }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

    });

  }, [viewer, locations, crowdData, activeLayer]);

  const handleLayerChange = (layer: string) => {
    setActiveLayer(layer);
  };

  const currentCrowdForSelected = crowdData?.find((c: any) => c.location_id === selectedLoc?.id) || { crowd_count: 240, occupancy_percent: 24 };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex justify-between items-center bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
            <MapIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-slate-100 tracking-tight">Tirumala 3D Digital Twin</h2>
            <p className="text-xs text-slate-400 mt-1">WebGL-powered spatial environment mapping devotee densities</p>
          </div>
        </div>

        {/* Layer Selector */}
        <div className="bg-slate-900 border border-slate-800 p-1.5 rounded-xl flex gap-1 text-[10px] font-bold text-slate-400">
          {[
            { label: 'Live Crowd', val: 'current' },
            { label: 'ML Prediction', val: 'predicted' },
            { label: 'Congestion', val: 'congestion' }
          ].map(l => (
            <button
              key={l.val}
              onClick={() => handleLayerChange(l.val)}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                activeLayer === l.val 
                  ? 'bg-amber-500 text-slate-950 shadow-md' 
                  : 'hover:text-slate-200'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        
        {/* Cesium canvas map container */}
        <div className="lg:col-span-3 bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-xl h-[550px] relative">
          
          {/* Map canvas */}
          <div ref={containerRef} className="w-full h-full">
            {!cesiumLoaded && (
              <div className="w-full h-full flex flex-col items-center justify-center text-center p-8 bg-slate-950">
                <Info className="w-12 h-12 text-slate-600 mb-3" />
                <h3 className="font-extrabold text-sm text-slate-200">Initializing 3D Digital Twin</h3>
                <p className="text-xs text-slate-500 mt-2 max-w-sm">Loading high-resolution topography tiles and satellite telemetry...</p>
              </div>
            )}
          </div>

          {/* Fallback mock map details if viewer failed or runs offline */}
          {cesiumLoaded && !viewer && (
            <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center text-center p-8">
              <div className="max-w-md space-y-4">
                <div className="w-12 h-12 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 mx-auto">
                  <Landmark className="w-6 h-6 animate-pulse" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-200 text-sm">2D Satellite Spatial Map (Demo Mode)</h3>
                  <p className="text-[11px] text-slate-500 mt-1">WebGL is disabled or Cesium ion token is offline. Displaying 2D coordinate hubs.</p>
                </div>
                
                {/* 2D hotspots view */}
                <div className="grid grid-cols-3 gap-2 pt-4">
                  {locations?.map((l: any) => (
                    <button
                      key={l.id}
                      onClick={() => setSelectedLoc(l)}
                      className="p-3 bg-slate-900 border border-slate-800 hover:border-amber-500 rounded-xl text-center transition-all"
                    >
                      <span className="text-[10px] font-bold text-slate-200 block truncate">{l.name}</span>
                      <span className="text-[9px] text-amber-500 mt-1 block">Inspect</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Watermark label */}
          <div className="absolute bottom-4 left-4 px-3 py-1.5 rounded-lg bg-slate-950/80 backdrop-blur border border-slate-800 text-[10px] text-slate-500 font-bold z-10">
            CESIUMJS ENGINE · LIVE DIGITIZED SECTORS
          </div>

        </div>

        {/* Right side Location inspector */}
        <div className="lg:col-span-1 bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg flex flex-col justify-between h-[550px]">
          
          <div className="space-y-6">
            <div>
              <h3 className="font-bold text-sm text-slate-200">Sector Inspector</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">Click map hotspots to analyze live logs</p>
            </div>

            {selectedLoc ? (
              <div className="space-y-4">
                <div className="border-b border-slate-900 pb-3">
                  <h4 className="font-extrabold text-sm text-amber-500">{selectedLoc.name}</h4>
                  <span className="text-[10px] text-slate-500 mt-1 block">Coordinates: {selectedLoc.latitude.toFixed(4)}, {selectedLoc.longitude.toFixed(4)}</span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-850">
                    <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block">Crowd Count</span>
                    <span className="text-sm font-black text-slate-100 mt-1 block">{currentCrowdForSelected.crowd_count} devs</span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-850">
                    <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block">Occupancy Rate</span>
                    <span className="text-sm font-black text-slate-100 mt-1 block">{currentCrowdForSelected.occupancy_percent}%</span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-900 border border-slate-850 space-y-1">
                  <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block">Sector Capacity</span>
                  <span className="text-xs font-bold text-slate-200 block">{selectedLoc.capacity} pilgrims limit</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-900 border border-slate-850 space-y-2">
                  <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block">Live Congestion Alert</span>
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${
                      currentCrowdForSelected.occupancy_percent > 80 ? 'bg-rose-500 animate-pulse' : (currentCrowdForSelected.occupancy_percent > 50 ? 'bg-amber-500' : 'bg-emerald-500')
                    }`}></span>
                    <span className="text-xs font-extrabold text-slate-200">
                      {currentCrowdForSelected.occupancy_percent > 80 ? 'CRITICAL CONGESTION' : (currentCrowdForSelected.occupancy_percent > 50 ? 'MODERATE FLOW' : 'LOW DENSITY')}
                    </span>
                  </div>
                </div>

              </div>
            ) : (
              <div className="h-48 border border-dashed border-slate-850 rounded-2xl flex items-center justify-center p-6 text-center text-xs text-slate-500">
                <div>
                  <Eye className="w-8 h-8 text-slate-700 mx-auto mb-2" />
                  <p>Click a 3D locator bubble on the left map canvas to open telemetry diagnostics.</p>
                </div>
              </div>
            )}
          </div>

          <div className="text-[10px] text-slate-600 text-center border-t border-slate-900 pt-4">
            Twin models updated in real-time.
          </div>

        </div>

      </div>

    </div>
  );
};
export default DigitalTwin;
