import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CampaignMessages } from './campaign-messages';

describe('CampaignMessages', () => {
  let component: CampaignMessages;
  let fixture: ComponentFixture<CampaignMessages>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CampaignMessages],
    }).compileComponents();

    fixture = TestBed.createComponent(CampaignMessages);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
