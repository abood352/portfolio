import type { PropertyType, Purpose } from '../api/types';

/** Hand-written ad copy for the sample listings. Texts never claim facts the record may contradict. */
interface Ad {
  ar: string;
  en: string;
  only?: Purpose;
}

export const ads: Record<PropertyType, Ad[]> = {
  apartment: [
    { ar: 'مدخل مستقل، العداد منفصل، والمكيفات راكبة.\nالإيجار على دفعتين أو دفعة واحدة، المفتاح عند المكتب.', en: 'Separate entrance and meter, air conditioners installed.\nKey is with the office.', only: 'rent' },
    { ar: 'الصك إلكتروني والإفراغ فوري. السعي على المشتري.', en: 'Electronic deed, immediate transfer. Commission paid by the buyer.', only: 'sale' },
    { ar: 'المجلس قريب من المدخل، والمطبخ له شباك على المنور.', en: 'Majlis by the entrance, kitchen window onto the light well.' },
    { ar: 'غرفة النوم الرئيسية بحمامها، وباقي الغرف على ممر واحد.\nالمعاينة بعد صلاة العصر.', en: 'Master bedroom with bathroom, other rooms off one hallway.\nViewings after Asr.' },
    { ar: 'تم دهانها قبل العرض، والسباكة مفحوصة.', en: 'Freshly painted, plumbing checked.' },
    { ar: 'للعوائل فقط. لا يوجد تأجير يومي.', en: 'Families only. No daily letting.', only: 'rent' },
    { ar: 'البائع يقبل التمويل البنكي، والتقييم عليكم.', en: 'Bank finance accepted; buyer arranges valuation.', only: 'sale' },
    { ar: 'العمارة هادئة، ومدخلها بإنتركم.\nخزان مستقل لكل شقة.', en: 'Quiet building with intercom entry.\nSeparate water tank per flat.' },
  ],
  villa: [
    { ar: 'المجلس والمقلط على المدخل، والعائلة في الخلف بمدخل ثان.\nالصك جاهز للإفراغ.', en: 'Majlis and dining at the front, family wing at the back with its own door.\nDeed ready.', only: 'sale' },
    { ar: 'حوش أمامي يكفي سيارتين، والسطح معزول.', en: 'Front yard fits two cars, insulated roof.' },
    { ar: 'يسكنها المالك حالياً، والتسليم بعد شهر من العربون.', en: 'Owner occupied; handover a month after deposit.', only: 'sale' },
    { ar: 'العقد سنوي في منصة إيجار، والصيانة الكبيرة على المالك.', en: 'Yearly Ejar contract, major repairs on the landlord.', only: 'rent' },
    { ar: 'ضمانات السباكة والكهرباء متوفرة عند المكتب.\nالمعاينة بموعد فقط.', en: 'Plumbing and wiring warranties held at the office.\nViewings by appointment.' },
    { ar: 'الدرج داخلي، وغرف النوم كلها في الدور العلوي.', en: 'Internal stairs, all bedrooms upstairs.' },
    { ar: 'خزان أرضي كبير وغطاس. فاتورة الكهرباء متاحة للاطلاع.', en: 'Large ground tank with pump. Power bills available.' },
  ],
  floor: [
    { ar: 'الدور الثاني، مدخل مستقل، مكيفات راكبة، العداد منفصل. الإيجار على دفعتين', en: 'Second floor, own entrance, air conditioners installed, separate meter. Rent in two payments', only: 'rent' },
    { ar: 'دور بمدخلين، واحد للرجال.\nالسطح مشترك مع المالك.', en: 'Two entrances, one for guests.\nRoof shared with the owner.' },
    { ar: 'المالك ساكن في الدور الأرضي، ويفضل عائلة صغيرة.', en: 'Owner lives downstairs and prefers a small family.', only: 'rent' },
    { ar: 'صك مستقل للدور، والإفراغ خلال أسبوع.', en: 'Separate title deed, transfer within a week.', only: 'sale' },
    { ar: 'المطبخ واسع وبجانبه مستودع صغير.', en: 'Wide kitchen with a small store beside it.' },
    { ar: 'خزان علوي مستقل وعداد كهرباء باسم الساكن.', en: 'Own roof tank; power meter in the tenant’s name.' },
    { ar: 'الضمانات سارية، والمعاينة مساءً.', en: 'Warranties still valid. Evening viewings.', only: 'sale' },
  ],
  townhouse: [
    { ar: 'دورين وسطح، والحوش من الجهتين.', en: 'Two floors and a roof, yard on both sides.' },
    { ar: 'داخل مجمع ببوابة واحدة، ورسوم الصيانة سنوية.', en: 'Gated compound, yearly service fee.' },
    { ar: 'المجلس في الأرضي، وثلاث غرف نوم فوق على الأقل.\nالصك مفرز.', en: 'Majlis downstairs, at least three bedrooms up.\nIndividual deed.' },
    { ar: 'الجار من جهة واحدة فقط.', en: 'Attached on one side only.' },
    { ar: 'موقف داخل السور، وغرفة غسيل في السطح.', en: 'Parking inside the wall, laundry room on the roof.' },
    { ar: 'التسليم فوري، والمفتاح عند المكتب.', en: 'Vacant now, key at the office.' },
  ],
  land: [
    { ar: 'أرض مستوية، صك إلكتروني، جاهزة للإفراغ.', en: 'Level plot, electronic deed, ready to transfer.' },
    { ar: 'الجيران بانين من الجهتين، والكهرباء واصلة للشارع.', en: 'Built neighbours on both sides, power on the street.' },
    { ar: 'السعر قابل للتفاوض للجاد. السعي 2.5%.', en: 'Negotiable for serious buyers. 2.5% commission.' },
    { ar: 'مناسبة لفيلتين بعد الفرز، راجع اشتراطات البلدية.', en: 'May split into two villas, subject to municipal rules.' },
    { ar: 'الأطوال حسب الصك، ولا يوجد رهن.\nالمعاينة في أي وقت.', en: 'Dimensions per deed, no mortgage.\nVisit any time.' },
    { ar: 'التربة مختبرة، والتقرير عند المكتب.', en: 'Soil tested, report at the office.' },
  ],
};
