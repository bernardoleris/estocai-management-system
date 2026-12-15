package br.com.system.validation;

/**
 * Semantic maximum lengths for user supplied text.
 * These are UTF-16 code unit limits, matching browser maxlength and Java String.length().
 */
public final class TextLimits {
    public static final int PRODUCT_NAME = 100;
    public static final int PRODUCT_DESCRIPTION = 255;
    public static final int SALE_NOTES = 200;
    public static final int SALE_CANCELLATION_REASON = 255;
    public static final int STOCK_MOVEMENT_REASON = 255;
    public static final int STOCK_MOVEMENT_OBSERVATION = 255;
    public static final int ALERT_MESSAGE = 255;
    public static final int CATALOG_LABEL = 80;

    private TextLimits() {}
}
