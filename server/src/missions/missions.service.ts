import { Injectable } from '@nestjs/common';

@Injectable()
export class MissionsService {
  private readonly catalog = [
    {
      code: 'intro_01',
      title: 'Добро пожаловать',
      type: 'main',
      rewardMoney: 400,
    },
    {
      code: 'side_wheels',
      title: 'На колёсах',
      type: 'side',
      rewardMoney: 250,
    },
    {
      code: 'side_package',
      title: 'Курьерская доставка',
      type: 'side',
      rewardMoney: 350,
    },
    {
      code: 'side_realty',
      title: 'Крыша над головой',
      type: 'side',
      rewardMoney: 200,
    },
  ];

  list() {
    return this.catalog;
  }
}
