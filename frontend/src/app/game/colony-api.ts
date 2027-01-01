import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Colony, Game, Plot } from './model';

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

  build(id: string, type: string, plot: Plot): Promise<Colony> {
    return this.post(`/api/colonies/${id}/buildings`, { type, row: plot.row, col: plot.col });
  }

  upgrade(id: string, plot: Plot, fromLevel: number): Promise<Colony> {
    return this.post(`/api/colonies/${id}/buildings/${plot.row}/${plot.col}/upgrade`, { fromLevel });
  }

  demolish(id: string, plot: Plot): Promise<Colony> {
    return firstValueFrom(this.http.delete<Colony>(`/api/colonies/${id}/buildings/${plot.row}/${plot.col}`));
  }

  expand(id: string): Promise<Colony> {
    return this.post(`/api/colonies/${id}/expansion`);
  }

  private post(url: string, body: object = {}): Promise<Colony> {
    return firstValueFrom(this.http.post<Colony>(url, body));
  }
}
