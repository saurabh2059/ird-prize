/** Shapes a Draw document for API output. Returns null for missing refs. */
export function serializeDraw(draw) {
  if (!draw) return null;
  return {
    id: String(draw._id),
    titleEn: draw.titleEn,
    titleNe: draw.titleNe,
    categoryTitleEn: draw.categoryTitleEn,
    categoryTitleNe: draw.categoryTitleNe,
    periodStartBS: draw.periodStartBS,
    periodEndBS: draw.periodEndBS,
    periodStartAD: draw.periodStartAD,
    periodEndAD: draw.periodEndAD,
    announcedDateBS: draw.announcedDateBS,
    announcedDateAD: draw.announcedDateAD,
    claimDeadlineAD: draw.claimDeadlineAD,
    claimDeadlineBS: draw.claimDeadlineBS,
    claimOpen: draw.claimOpen,
    fiscalYearCode: draw.fiscalYearCode,
    sourceUrl: draw.sourceUrl,
    scrapedAt: draw.scrapedAt,
  };
}

/** Shapes a Winner document for API output. */
export function serializeWinner(winner) {
  return {
    id: String(winner._id),
    coupon: winner.couponDisplay,
    prizeTier: winner.prizeTier,
    prizeAmount: winner.prizeAmount,
    winnerRank: winner.winnerRank,
    fiscalYearCode: winner.fiscalYearCode,
    drawId: winner.draw?._id ? String(winner.draw._id) : String(winner.draw),
  };
}
