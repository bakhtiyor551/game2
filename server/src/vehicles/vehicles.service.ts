import { Injectable } from '@nestjs/common';

@Injectable()
export class VehiclesService {
  private readonly catalog = [
    { code: 'sedan_01', name: 'City Sedan', price: 12000 },
    { code: 'bike_01', name: 'Street Bike', price: 4500 },
    { code: 'bus_01', name: 'Transit Bus', price: 80000 },
    { code: 'truck_01', name: 'Hauler', price: 35000 },
  ];

  list() {
    return this.catalog;
  }
}
