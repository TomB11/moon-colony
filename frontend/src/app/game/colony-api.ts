import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Colony, Game, Plot, PlotPreview } from './model';

@Injectable({ providedIn: 'root' })
export class ColonyApi {
  private readonly http = inject(HttpClient);

  game(): Promise<Game> {
    return firstValueFrom(this.http.get<Game>('/api/game'));
  }

  create(): Promise<Colony> {
    return this.post('/api/colonies');
  }

  load(id: string): Promise<Colony> {
    return firstValueFrom(this.http.get<Colony>(`/api/colonies/${id}`));
  }

  advanceDay(id: string, fromDay: number): Promise<Colony> {
    return this.post(`/api/colonies/${id}/days`, { fromDay });
  }

  /** What a building of this type would do on each plot. */
  plots(id: string, type: string): Promise<PlotPreview[]> {
    return firstValueFrom(this.http.get<PlotPreview[]>(`/api/colonies/${id}/plots/${type}`));
  }

  build(id: string, type: string, plot: Plot): Promise<Colony> {
    return this.post(`/api/colonies/${id}/buildings`, { type, row: plot.row, col: plot.col });
  }

  upgrade(id: string, plot: Plot, fromLevel: number): Promise<Colony> {
    return this.post(`/api/colonies/${id}/buildings/${plot.row}/${plot.col}/upgrade`, { fromLevel });
  }

  demolish(id: string, plot: Plot): Promise<Colony> {
    return firstValueFrom(this.http.delete<Colony>(`/api/colonies/${id}/buildings/${plot.row}/${plot.col}`));
  }

  /** The present size says which expansion is meant, so a repeated click does not buy two. */
  expand(id: string, fromGrid: number): Promise<Colony> {
    return this.post(`/api/colonies/${id}/expansion`, { fromGrid });
  }

  /** Remembers that the player has seen the end of the level. */
  finishSeen(id: string): Promise<Colony> {
    return this.post(`/api/colonies/${id}/finish-seen`);
  }

  private post(url: string, body: object = {}): Promise<Colony> {
    return firstValueFrom(this.http.post<Colony>(url, body));
  }
}
