package lk.wasantha.hardware.quote;

import static lk.wasantha.hardware.quote.QuoteData.*;
import static org.assertj.core.api.Assertions.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class QuoteRulesTest {
    private final Material sand = new Material("sand", "River sand", "cubes", 2);
    private final Material bricks = new Material("bricks", "Red clay bricks", "pieces", 0);

    @Test
    void roundsEachQuotedLineToCentsBeforeAddingDelivery() {
        var price = new Pricing(List.of(new PriceInput("sand", new BigDecimal("1.25"), new BigDecimal("18.35"))),
                new BigDecimal("400.00"), null);
        var bill = QuoteRules.price(price, List.of(), Map.of("sand", sand));
        assertThat(bill.subtotal()).isEqualByComparingTo("22.94");
        assertThat(bill.total()).isEqualByComparingTo("422.94");
    }

    @Test
    void rejectsFractionalBricksNegativeFeesAndChangedRequestedQuantities() {
        assertThatThrownBy(() -> QuoteRules.quantity(new BigDecimal("4.5"), bricks)).isInstanceOf(QuoteProblem.class);
        assertThatThrownBy(() -> QuoteRules.money(new BigDecimal("-1"), true)).isInstanceOf(QuoteProblem.class);
        var requested = List.of(new RequestedLine("bricks", bricks.name(), bricks.unit(), new BigDecimal("800")));
        var changed = new Pricing(List.of(new PriceInput("bricks", BigDecimal.ONE, BigDecimal.TEN)), BigDecimal.ZERO, null);
        assertThatThrownBy(() -> QuoteRules.price(changed, requested, Map.of("bricks", bricks)))
                .isInstanceOf(QuoteProblem.class);
    }
}
