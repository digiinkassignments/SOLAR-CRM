import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';

String moneyRaw(String value) => value.replaceAll(RegExp(r'[₹,\s]'), '');
String moneyPayload(String value) =>
    moneyRaw(value).replaceFirst(RegExp(r'\.$'), '');
double moneyValue(String value) => double.tryParse(moneyRaw(value)) ?? 0;
String indianMoney(double value) {
  final number = NumberFormat('#,##,##0.##', 'en_IN').format(value.abs());
  return '${value < 0 ? '-' : ''}₹$number';
}

String indianMoneyInput(String value) {
  final raw = moneyRaw(value);
  if (raw.isEmpty) return '';
  final parts = raw.split('.');
  final whole = NumberFormat(
    '#,##,##0',
    'en_IN',
  ).format(int.tryParse(parts.first) ?? 0);
  return parts.length > 1 ? '$whole.${parts[1]}' : whole;
}

class IndianMoneyFormatter extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue oldValue,
    TextEditingValue newValue,
  ) {
    if (!newValue.composing.isCollapsed) return newValue;
    var raw = moneyRaw(newValue.text);
    final leadingDecimal = raw.startsWith('.');
    if (leadingDecimal) raw = '0$raw';
    if (!RegExp(r'^\d{0,10}(?:\.\d{0,2})?$').hasMatch(raw)) return oldValue;
    final formatted = indianMoneyInput(raw);
    final offset = newValue.selection.baseOffset.clamp(0, newValue.text.length);
    final before =
        moneyRaw(newValue.text.substring(0, offset)).length +
        (leadingDecimal && offset > 0 ? 1 : 0);
    var caret = 0, count = 0;
    while (caret < formatted.length && count < before) {
      if (formatted[caret] != ',') count++;
      caret++;
    }
    return TextEditingValue(
      text: formatted,
      selection: TextSelection.collapsed(offset: caret),
    );
  }
}

class CustomerMoneyField extends StatelessWidget {
  final TextEditingController controller;
  final String label;
  final bool enabled;
  final ValueChanged<String>? onChanged;
  const CustomerMoneyField({
    super.key,
    required this.controller,
    required this.label,
    this.enabled = true,
    this.onChanged,
  });
  @override
  Widget build(BuildContext context) => TextFormField(
    controller: controller,
    enabled: enabled,
    keyboardType: const TextInputType.numberWithOptions(decimal: true),
    inputFormatters: [IndianMoneyFormatter()],
    onChanged: onChanged,
    decoration: InputDecoration(labelText: label, prefixText: '₹ '),
    validator: (value) {
      final raw = moneyRaw(value ?? '');
      if (raw.isNotEmpty &&
          (!RegExp(r'^\d+(?:\.\d{0,2})?$').hasMatch(raw) ||
              !moneyValue(raw).isFinite)) {
        return 'Enter a valid amount';
      }
      return null;
    },
  );
}

class OpeningMoneySummary extends StatelessWidget {
  final TextEditingController contract, payment, loan, refund;
  const OpeningMoneySummary({
    super.key,
    required this.contract,
    required this.payment,
    required this.loan,
    required this.refund,
  });
  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: Listenable.merge([contract, payment, loan, refund]),
    builder: (context, _) {
      int cents(TextEditingController c) => (moneyValue(c.text) * 100).round();
      final received = cents(payment) + cents(loan);
      final due = (cents(contract) - received).clamp(0, 99999999999999);
      final refundable = (received - cents(contract) - cents(refund)).clamp(
        0,
        99999999999999,
      );
      final net = (due - refundable) / 100;
      final color = net < 0
          ? Theme.of(context).colorScheme.error
          : net > 0
          ? (Theme.of(context).brightness == Brightness.dark
                ? Colors.amber.shade200
                : Colors.brown.shade800)
          : (Theme.of(context).brightness == Brightness.dark
                ? Colors.green.shade300
                : Colors.green.shade800);
      Widget card(
        String title,
        String value,
        String subtitle,
        Color? foreground,
      ) => Container(
        width: double.infinity,
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Theme.of(context).colorScheme.surfaceContainerLow,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: Theme.of(context).dividerColor),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title),
            const SizedBox(height: 6),
            Text(
              value,
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.bold,
                color: foreground,
              ),
            ),
            const SizedBox(height: 6),
            Text(subtitle, style: TextStyle(fontSize: 12, color: foreground)),
          ],
        ),
      );
      final total = card(
        'Total received',
        indianMoney(received / 100),
        'Payment received + loan disbursed',
        null,
      );
      final balance = Semantics(
        liveRegion: true,
        child: card(
          'Net balance',
          indianMoney(net),
          net < 0
              ? 'Refund payable to buyer'
              : net > 0
              ? 'Balance due'
              : 'Settled',
          color,
        ),
      );
      return LayoutBuilder(
        builder: (context, box) => box.maxWidth < 500
            ? Column(children: [total, const SizedBox(height: 12), balance])
            : IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Expanded(child: total),
                    const SizedBox(width: 12),
                    Expanded(child: balance),
                  ],
                ),
              ),
      );
    },
  );
}
