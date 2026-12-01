'use client';

import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';

import { Check, Crosshair } from 'lucide-react';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

import type { Gestures, MapContent, MapEngine, MapOptions } from './map-engine';
import { categories, categoryIcons } from './shared';
import styles from './gta6-map.module.css';

export type LeonidaMapHandle = Omit<MapEngine, 'update' | 'destroy' | 'setGestures'>;

type Props = MapContent & Omit<MapOptions, 'icons'> & {
  label: string;
  gestures: Gestures;
  onReady: () => void;
  onError: () => void;
};

const LeonidaMap = forwardRef<LeonidaMapHandle, Props>(function LeonidaMap(props, ref) {
  const { pins, areas, found, selectedId, selectedRegion, label, gestures } = props;
  const element = useRef<HTMLDivElement>(null);
  const templates = useRef<HTMLDivElement>(null);
  const engine = useRef<MapEngine>();
  const latest = useRef(props);
  latest.current = props;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let disposed = false;
    async function start() {
      // Leaflet needs `window`, so it is fetched only here, on this page.
      const L = (await import('leaflet')).default;
      await import('leaflet.markercluster');
      const { createMapEngine } = await import('./map-engine');
      if (disposed || !element.current || !templates.current) return;
      const icons = Object.fromEntries(Array.from(templates.current.children, child =>
        [child.getAttribute('data-icon'), child.innerHTML]));
      engine.current = createMapEngine(L, element.current, {
        icons,
        labels: latest.current.labels,
        insets: () => latest.current.insets(),
        onSelect: id => latest.current.onSelect(id),
        onSelectArea: area => latest.current.onSelectArea(area),
        onBackground: () => latest.current.onBackground(),
        onZoom: state => latest.current.onZoom(state),
      });
      setReady(true);
    }
    start().catch(error => {
      console.error(error);
      latest.current.onError();
    });
    return () => {
      disposed = true;
      engine.current?.destroy();
      engine.current = undefined;
    };
  }, []);

  useEffect(() => {
    if (ready) engine.current?.update({ pins, areas, found, selectedId, selectedRegion });
  }, [ready, pins, areas, found, selectedId, selectedRegion]);

  useEffect(() => {
    if (ready) engine.current?.setGestures(gestures);
  }, [ready, gestures]);

  // Runs after the markers above, so the parent can immediately move to one.
  useEffect(() => {
    if (ready) latest.current.onReady();
  }, [ready]);

  useImperativeHandle(ref, () => ({
    focus: item => engine.current?.focus(item),
    keepVisible: item => engine.current?.keepVisible(item),
    frame: points => engine.current?.frame(points),
    frameIfHidden: points => engine.current?.frameIfHidden(points),
    jumpToBounds: bounds => engine.current?.jumpToBounds(bounds),
    zoomIn: () => engine.current?.zoomIn(),
    zoomOut: () => engine.current?.zoomOut(),
    showAll: () => engine.current?.showAll(),
    showKeys: () => engine.current?.showKeys(),
  }), []);

  return (
    <>
      <div ref={element} className={styles.canvas} role="region" aria-label={label} />
      <div ref={templates} hidden>
        {categories.map(category => {
          const Icon = categoryIcons[category];
          return <span key={category} data-icon={category}><Icon size={17} /></span>;
        })}
        <span data-icon="found"><Check size={17} /></span>
        <span data-icon="area"><Crosshair size={13} /></span>
      </div>
    </>
  );
});

export default LeonidaMap;
