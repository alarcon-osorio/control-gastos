import { Injectable, inject, signal } from '@angular/core';
import { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE } from './supabase.client';

export interface PortalPago {
  id: string;
  usuarioId: string;
  nombre: string;
  url: string;
  creadoEn: string;
}

interface PortalPagoRow {
  id: string;
  usuario_id: string;
  nombre: string;
  url: string;
  creado_en: string;
}

@Injectable({ providedIn: 'root' })
export class PortalesPagoService {
  private readonly supabase: SupabaseClient = inject(SUPABASE);
  private readonly portalesSignal = signal<PortalPago[]>([]);
  readonly portales = this.portalesSignal.asReadonly();

  async cargar(usuarioId: string): Promise<void> {
    const { data, error } = await this.supabase
      .from('portales_pago')
      .select('id, usuario_id, nombre, url, creado_en')
      .eq('usuario_id', usuarioId)
      .order('creado_en', { ascending: true });
    if (error) throw error;
    this.portalesSignal.set((data ?? []).map((row) => this.mapear(row as PortalPagoRow)));
  }

  async agregar(usuarioId: string, nombre: string, url: string): Promise<{ ok: boolean; mensaje: string }> {
    const nombreLimpio = nombre.trim();
    const urlLimpia = url.trim();
    if (!nombreLimpio) return { ok: false, mensaje: 'Ingresa el nombre del portal.' };
    if (nombreLimpio.length > 80) return { ok: false, mensaje: 'El nombre no puede superar 80 caracteres.' };
    let parsed: URL;
    try {
      parsed = new URL(urlLimpia);
    } catch {
      return { ok: false, mensaje: 'Ingresa una URL válida.' };
    }
    if (parsed.protocol !== 'https:') {
      return { ok: false, mensaje: 'Por seguridad, los portales deben utilizar HTTPS.' };
    }
    if (this.portalesSignal().some((p) => p.url.toLowerCase() === parsed.href.toLowerCase())) {
      return { ok: false, mensaje: 'Ese portal ya está registrado.' };
    }
    const { data, error } = await this.supabase
      .from('portales_pago')
      .insert({ usuario_id: usuarioId, nombre: nombreLimpio, url: parsed.href })
      .select('id, usuario_id, nombre, url, creado_en')
      .single();
    if (error) throw error;
    this.portalesSignal.update((items) => [...items, this.mapear(data as PortalPagoRow)]);
    return { ok: true, mensaje: 'Portal agregado correctamente.' };
  }

  async actualizar(usuarioId: string, id: string, nombre: string, url: string): Promise<{ ok: boolean; mensaje: string }> {
    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) return { ok: false, mensaje: 'Ingresa el nombre del portal.' };
    if (nombreLimpio.length > 80) return { ok: false, mensaje: 'El nombre no puede superar 80 caracteres.' };
    let parsed: URL;
    try { parsed = new URL(url.trim()); }
    catch { return { ok: false, mensaje: 'Ingresa una URL válida.' }; }
    if (parsed.protocol !== 'https:') return { ok: false, mensaje: 'Por seguridad, los portales deben utilizar HTTPS.' };
    if (this.portalesSignal().some((p) => p.id !== id && p.url.toLowerCase() === parsed.href.toLowerCase())) {
      return { ok: false, mensaje: 'Ese portal ya está registrado.' };
    }
    const { data, error } = await this.supabase.from('portales_pago')
      .update({ nombre: nombreLimpio, url: parsed.href }).eq('id', id).eq('usuario_id', usuarioId)
      .select('id, usuario_id, nombre, url, creado_en').single();
    if (error) throw error;
    const actualizado = this.mapear(data as PortalPagoRow);
    this.portalesSignal.update((items) => items.map((item) => item.id === id ? actualizado : item));
    return { ok: true, mensaje: 'Portal actualizado correctamente.' };
  }

  async eliminar(id: string): Promise<void> {
    const { error } = await this.supabase.from('portales_pago').delete().eq('id', id);
    if (error) throw error;
    this.portalesSignal.update((items) => items.filter((item) => item.id !== id));
  }

  private mapear(row: PortalPagoRow): PortalPago {
    return {
      id: row.id,
      usuarioId: row.usuario_id,
      nombre: row.nombre,
      url: row.url,
      creadoEn: row.creado_en,
    };
  }
}
