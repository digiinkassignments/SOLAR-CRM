import 'customer_money.dart';
import '../../../widgets/duplicate_check_panel.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/constants/app_typography.dart';
import '../../../models/customer_model.dart';
import '../../../providers/customer_provider.dart';

class EditCustomerSheet extends StatefulWidget {
  final CustomerModel customer;

  const EditCustomerSheet({super.key, required this.customer});

  @override
  State<EditCustomerSheet> createState() => _EditCustomerSheetState();
}

class _EditCustomerSheetState extends State<EditCustomerSheet> {
  final _duplicateKey = GlobalKey<DuplicateCheckPanelState>();
  final _duplicatePhoneFocus = FocusNode();
  final _duplicateAltFocus = FocusNode();
  final _formKey = GlobalKey<FormState>();

  late final TextEditingController _nameController;
  late final TextEditingController _mobileController;
  late final TextEditingController _altMobileController;
  late final TextEditingController _emailController;
  late final TextEditingController _addressController;
  late final TextEditingController _cityController;
  late final TextEditingController _stateController;
  late final TextEditingController _pincodeController;
  late final TextEditingController _consumerNumberController;
  late final TextEditingController _discomController;
  late final TextEditingController _sanctionedLoadController;
  late final TextEditingController _gstinController;
  late final TextEditingController _notesController;

  final _loanSanctionedController = TextEditingController();
  final _loanDisbursedController = TextEditingController();
  final _refundPaidController = TextEditingController();
  final _refundDateController = TextEditingController();
  final _refundModeController = TextEditingController();
  final _refundRefController = TextEditingController();
  final _sourceController = TextEditingController();
  final _plantController = TextEditingController();
  final _amountController = TextEditingController();
  final _paidController = TextEditingController();
  final _invoiceRefController = TextEditingController();
  final _paymentDateController = TextEditingController();
  final _paymentRefController = TextEditingController();
  String _paymentMode = 'Bank Transfer';
  bool _loadingOpening = true;
  bool _loadFailed = false;
  late String _solarRequirement;
  late String _status;
  bool _isLoading = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _duplicatePhoneFocus.addListener(() {
      if (!_duplicatePhoneFocus.hasFocus) {
        _duplicateKey.currentState?.checkPhone();
      }
    });
    _duplicateAltFocus.addListener(() {
      if (!_duplicateAltFocus.hasFocus) {
        _duplicateKey.currentState?.checkPhone();
      }
    });
    _nameController = TextEditingController(text: widget.customer.customerName);
    _mobileController = TextEditingController(
      text: widget.customer.mobileNumber,
    );
    _altMobileController = TextEditingController(
      text: widget.customer.alternateNumber ?? "",
    );
    _emailController = TextEditingController(text: widget.customer.email ?? "");
    _addressController = TextEditingController(
      text: widget.customer.address ?? "",
    );
    _cityController = TextEditingController(text: widget.customer.city ?? "");
    _stateController = TextEditingController(text: widget.customer.state ?? "");
    _pincodeController = TextEditingController(
      text: widget.customer.pincode ?? "",
    );
    _consumerNumberController = TextEditingController(
      text: widget.customer.electricityConsumerNumber ?? "",
    );
    _discomController = TextEditingController(
      text: widget.customer.discomName ?? "",
    );
    _sanctionedLoadController = TextEditingController(
      text: widget.customer.sanctionedLoadKw != null
          ? widget.customer.sanctionedLoadKw.toString()
          : "",
    );
    _gstinController = TextEditingController(
      text: widget.customer.customerGstin ?? "",
    );
    _notesController = TextEditingController(text: widget.customer.notes ?? "");

    _solarRequirement = widget.customer.solarRequirement;
    _status = widget.customer.status;
    _sourceController.text = widget.customer.leadSource ?? '';
    WidgetsBinding.instance.addPostFrameCallback((_) => _loadOpening());
  }

  Future<void> _loadOpening() async {
    final detail = await context.read<CustomerProvider>().fetchCustomerById(
      widget.customer.id,
    );
    if (!mounted) return;
    final o = detail?.openingRecord;
    setState(() {
      if (detail != null) {
        final c = detail.customer;
        _nameController.text = c.customerName;
        _mobileController.text = c.mobileNumber;
        _altMobileController.text = c.alternateNumber ?? '';
        _emailController.text = c.email ?? '';
        _addressController.text = c.address ?? '';
        _cityController.text = c.city ?? '';
        _stateController.text = c.state ?? '';
        _pincodeController.text = c.pincode ?? '';
        _consumerNumberController.text = c.electricityConsumerNumber ?? '';
        _discomController.text = c.discomName ?? '';
        _sanctionedLoadController.text = c.sanctionedLoadKw?.toString() ?? '';
        _gstinController.text = c.customerGstin ?? '';
        _notesController.text = c.notes ?? '';
        _sourceController.text = c.leadSource ?? '';
        _status = c.status;
        _solarRequirement = c.solarRequirement;
      }
      _loanSanctionedController.text = o?.loanSanctionedAmount.toString() ?? '';
      _loanDisbursedController.text = o?.loanDisbursedAmount.toString() ?? '';
      _refundPaidController.text = o?.refundPaidAmount.toString() ?? '';
      _refundDateController.text = o?.refundDate?.toString() ?? '';
      _refundModeController.text = o?.refundMode ?? 'Bank Transfer';
      _refundRefController.text = o?.refundReference?.toString() ?? '';
      _loadingOpening = false;
      _loadFailed = detail == null;
      _errorMessage = detail == null
          ? 'Could not load latest customer. Close and retry before editing.'
          : null;
      _plantController.text =
          (o?.plantSizeKw ?? detail?.customer.plantSizeKw)?.toString() ?? '';
      _amountController.text = o?.invoiceAmount.toString() ?? '';
      _paidController.text = o?.amountPaid.toString() ?? '';
      _invoiceRefController.text = o?.invoiceReference ?? '';
      _paymentDateController.text = (o?.paymentDate ?? '').split('T').first;
      _paymentMode = o?.paymentMode ?? 'Bank Transfer';
      _paymentRefController.text = o?.paymentReference ?? '';
      _amountController.text = indianMoneyInput(_amountController.text);
      _paidController.text = indianMoneyInput(_paidController.text);
      _loanSanctionedController.text = indianMoneyInput(
        _loanSanctionedController.text,
      );
      _loanDisbursedController.text = indianMoneyInput(
        _loanDisbursedController.text,
      );
      _refundPaidController.text = indianMoneyInput(_refundPaidController.text);
    });
  }

  @override
  void dispose() {
    for (final c in [
      _nameController,
      _mobileController,
      _altMobileController,
      _emailController,
      _addressController,
      _cityController,
      _stateController,
      _pincodeController,
      _consumerNumberController,
      _discomController,
      _sanctionedLoadController,
      _gstinController,
      _notesController,
      _loanSanctionedController,
      _loanDisbursedController,
      _refundPaidController,
      _refundDateController,
      _refundModeController,
      _refundRefController,
      _sourceController,
      _plantController,
      _amountController,
      _paidController,
      _invoiceRefController,
      _paymentDateController,
      _paymentRefController,
    ]) {
      c.dispose();
    }
    _duplicatePhoneFocus.dispose();
    _duplicateAltFocus.dispose();
    super.dispose();
  }

  void _handleUpdate() async {
    if (!_formKey.currentState!.validate()) return;

    final total = double.tryParse(moneyPayload(_amountController.text)) ?? 0;
    final received =
        (double.tryParse(moneyPayload(_paidController.text)) ?? 0) +
        (double.tryParse(moneyPayload(_loanDisbursedController.text)) ?? 0);
    final refund =
        double.tryParse(moneyPayload(_refundPaidController.text)) ?? 0;
    if (refund > (received - total).clamp(0, double.infinity)) {
      setState(() => _errorMessage = 'Refund paid exceeds refundable excess.');
      return;
    }
    if (refund > 0 &&
        (DateTime.tryParse(_refundDateController.text) == null ||
            ![
              'Bank Transfer',
              'UPI',
              'Cash',
              'Cheque',
              'Card',
              'Other',
            ].contains(_refundModeController.text))) {
      setState(
        () => _errorMessage = 'Enter a valid refund date and payment mode.',
      );
      return;
    }
    final approval = await _duplicateKey.currentState?.confirm();
    if (!mounted || approval == null) return;

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    final data = <String, dynamic>{
      'loan_sanctioned_amount': moneyPayload(_loanSanctionedController.text),
      'loan_disbursed_amount': moneyPayload(_loanDisbursedController.text),
      'refund_paid_amount': moneyPayload(_refundPaidController.text),
      'refund_date': _refundDateController.text.trim(),
      'refund_mode': _refundModeController.text.trim(),
      'refund_reference': _refundRefController.text.trim(),
      'lead_source': _sourceController.text.trim(),
      'plant_size_kw': _plantController.text.trim(),
      'invoice_amount': moneyPayload(_amountController.text),
      'payment_amount': moneyPayload(_paidController.text),
      'invoice_reference': _invoiceRefController.text.trim(),
      'payment_date': _paymentDateController.text.trim(),
      'payment_mode': _paymentMode,
      'payment_reference': _paymentRefController.text.trim(),
      'customer_name': _nameController.text.trim(),
      'mobile_number': _mobileController.text.trim(),
      'alternate_number': _altMobileController.text.trim().isNotEmpty
          ? _altMobileController.text.trim()
          : null,
      'email': _emailController.text.trim().isNotEmpty
          ? _emailController.text.trim()
          : null,
      'address': _addressController.text.trim().isNotEmpty
          ? _addressController.text.trim()
          : null,
      'city': _cityController.text.trim().isNotEmpty
          ? _cityController.text.trim()
          : null,
      'state': _stateController.text.trim().isNotEmpty
          ? _stateController.text.trim()
          : null,
      'pincode': _pincodeController.text.trim().isNotEmpty
          ? _pincodeController.text.trim()
          : null,
      'electricity_consumer_number':
          _consumerNumberController.text.trim().isNotEmpty
          ? _consumerNumberController.text.trim()
          : null,
      'discom_name': _discomController.text.trim().isNotEmpty
          ? _discomController.text.trim()
          : null,
      'sanctioned_load_kw': _sanctionedLoadController.text.trim().isNotEmpty
          ? double.tryParse(_sanctionedLoadController.text.trim())
          : null,
      'customer_gstin': _gstinController.text.trim().isNotEmpty
          ? _gstinController.text.trim()
          : null,
      'solar_requirement': _solarRequirement,
      'status': _status,
      'notes': _notesController.text.trim().isNotEmpty
          ? _notesController.text.trim()
          : null,
      'assigned_to': widget.customer.assignedTo,
    };

    final provider = Provider.of<CustomerProvider>(context, listen: false);
    data.addAll(approval);
    data['mobile_number'] = normalizeIndianMobile(_mobileController.text);
    data['alternate_number'] = normalizeIndianMobile(_altMobileController.text);
    final res = await provider.updateCustomer(widget.customer.id, data);

    if (!mounted) return;
    setState(() => _isLoading = false);

    if (res['code'] == 'DUPLICATE_RECORD') {
      await _duplicateKey.currentState?.showConflict(res['duplicates']);
      if (!mounted) return;
    }
    if (res['success'] == true) {
      Navigator.pop(context, true);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(res['message'] ?? "Customer updated successfully!"),
          backgroundColor: AppColors.emeraldGreen,
        ),
      );
    } else {
      setState(() {
        _errorMessage = res['message'] ?? "Failed to update customer.";
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final cardBg = isDark ? AppColors.darkCard : AppColors.lightCard;
    final borderColor = isDark ? AppColors.darkBorder : AppColors.lightBorder;
    final textPrimary = isDark
        ? AppColors.textPrimaryDark
        : AppColors.textPrimaryLight;
    final textSecondary = isDark
        ? AppColors.textSecondaryDark
        : AppColors.textSecondaryLight;
    final surfaceColor = isDark
        ? AppColors.darkSurface
        : AppColors.lightSurface;

    return Container(
      decoration: BoxDecoration(
        color: cardBg,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
        border: Border(top: BorderSide(color: borderColor)),
      ),
      padding: EdgeInsets.only(
        top: 20,
        left: 20,
        right: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 24,
      ),
      child: Form(
        key: _formKey,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: borderColor,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              const SizedBox(height: 16),

              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(
                      "Edit Customer Details",
                      style: AppTypography.heading(
                        size: 20,
                        color: textPrimary,
                      ),
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.close_rounded, size: 20),
                    onPressed: () => Navigator.pop(context),
                  ),
                ],
              ),
              Text(
                "Update customer profile & electricity utility identifiers.",
                style: AppTypography.caption(color: textSecondary),
              ),

              const SizedBox(height: 18),

              DuplicateCheckPanel(
                key: _duplicateKey,
                name: _nameController,
                phone: _mobileController,
                alternate: _altMobileController,
                recordType: 'customer',
                recordId: widget.customer.id,
                originalPhone: widget.customer.mobileNumber,
                originalAlternate: widget.customer.alternateNumber,
              ),
              if (_errorMessage != null) ...[
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.errorRed.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(
                      color: AppColors.errorRed.withValues(alpha: 0.3),
                    ),
                  ),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.error_outline_rounded,
                        color: AppColors.errorRed,
                        size: 18,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          _errorMessage!,
                          style: AppTypography.caption(
                            color: AppColors.errorRed,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
              ],

              // Customer Name
              Text(
                "CUSTOMER NAME *",
                style: AppTypography.badge(color: textSecondary),
              ),
              const SizedBox(height: 6),
              TextFormField(
                controller: _nameController,
                style: AppTypography.body(color: textPrimary),
                decoration: InputDecoration(
                  prefixIcon: const Icon(
                    Icons.person_outline_rounded,
                    size: 20,
                  ),
                ),
                validator: (val) => val == null || val.trim().isEmpty
                    ? "Customer name is required"
                    : null,
              ),

              const SizedBox(height: 14),

              // Mobile & Alternate Phone
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          "MOBILE NUMBER *",
                          style: AppTypography.badge(color: textSecondary),
                        ),
                        const SizedBox(height: 6),
                        TextFormField(
                          controller: _mobileController,
                          focusNode: _duplicatePhoneFocus,
                          keyboardType: TextInputType.phone,
                          style: AppTypography.body(color: textPrimary),
                          decoration: InputDecoration(
                            prefixIcon: const Icon(
                              Icons.phone_outlined,
                              size: 20,
                            ),
                          ),
                          validator: (val) {
                            if (val == null || val.trim().isEmpty) {
                              return "Required";
                            }
                            if (val.trim().length < 10) return "10 digits";
                            return null;
                          },
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          "ALTERNATE PHONE",
                          style: AppTypography.badge(color: textSecondary),
                        ),
                        const SizedBox(height: 6),
                        TextFormField(
                          controller: _altMobileController,
                          focusNode: _duplicateAltFocus,
                          keyboardType: TextInputType.phone,
                          style: AppTypography.body(color: textPrimary),
                          decoration: InputDecoration(
                            prefixIcon: const Icon(
                              Icons.phone_iphone_rounded,
                              size: 20,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),

              const SizedBox(height: 14),

              // Email
              Text(
                "EMAIL ADDRESS",
                style: AppTypography.badge(color: textSecondary),
              ),
              const SizedBox(height: 6),
              TextFormField(
                controller: _emailController,
                keyboardType: TextInputType.emailAddress,
                style: AppTypography.body(color: textPrimary),
                decoration: InputDecoration(
                  prefixIcon: const Icon(Icons.mail_outline_rounded, size: 20),
                ),
              ),

              const SizedBox(height: 14),

              // Solar Requirement
              Text(
                "SOLAR REQUIREMENT *",
                style: AppTypography.badge(color: textSecondary),
              ),
              const SizedBox(height: 6),
              Row(
                children: ["Residential", "Commercial", "Industrial"].map((
                  req,
                ) {
                  final isSel = _solarRequirement == req;
                  return Expanded(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 4.0),
                      child: InkWell(
                        onTap: () => setState(() => _solarRequirement = req),
                        borderRadius: BorderRadius.circular(10),
                        child: Container(
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          decoration: BoxDecoration(
                            color: isSel
                                ? AppColors.brandPrimary.withValues(alpha: 0.15)
                                : surfaceColor,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(
                              color: isSel
                                  ? AppColors.brandPrimary
                                  : borderColor,
                            ),
                          ),
                          child: Text(
                            req,
                            textAlign: TextAlign.center,
                            style: AppTypography.caption(
                              color: isSel
                                  ? AppColors.brandPrimary
                                  : textPrimary,
                              fontWeight: isSel
                                  ? FontWeight.bold
                                  : FontWeight.w500,
                            ),
                          ),
                        ),
                      ),
                    ),
                  );
                }).toList(),
              ),

              const SizedBox(height: 14),

              // Address, City, State, Pincode
              Text(
                "INSTALLATION ADDRESS",
                style: AppTypography.badge(color: textSecondary),
              ),
              const SizedBox(height: 6),
              TextFormField(
                controller: _addressController,
                style: AppTypography.body(color: textPrimary),
                decoration: const InputDecoration(
                  hintText: "Street / Plot address",
                ),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: TextFormField(
                      controller: _cityController,
                      style: AppTypography.body(color: textPrimary),
                      decoration: const InputDecoration(hintText: "City"),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: TextFormField(
                      controller: _stateController,
                      style: AppTypography.body(color: textPrimary),
                      decoration: const InputDecoration(hintText: "State"),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: TextFormField(
                      controller: _pincodeController,
                      keyboardType: TextInputType.number,
                      style: AppTypography.body(color: textPrimary),
                      decoration: const InputDecoration(hintText: "Pincode"),
                    ),
                  ),
                ],
              ),

              const SizedBox(height: 14),

              // Technical & Utility (Consumer No & DISCOM)
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          "ELECTRICITY CONSUMER #",
                          style: AppTypography.badge(color: textSecondary),
                        ),
                        const SizedBox(height: 6),
                        TextFormField(
                          controller: _consumerNumberController,
                          style: AppTypography.body(color: textPrimary),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          "DISCOM NAME",
                          style: AppTypography.badge(color: textSecondary),
                        ),
                        const SizedBox(height: 6),
                        TextFormField(
                          controller: _discomController,
                          style: AppTypography.body(color: textPrimary),
                        ),
                      ],
                    ),
                  ),
                ],
              ),

              const SizedBox(height: 14),

              Text(
                'PLANT & OPENING PAYMENT RECORD',
                style: AppTypography.badge(color: textSecondary),
              ),
              const SizedBox(height: 8),
              Text(
                'Edit the existing opening record. Linked tax invoices are managed separately.',
                style: AppTypography.caption(color: textSecondary),
              ),
              if (_loadingOpening) const LinearProgressIndicator(),
              for (final entry in <(TextEditingController, String, bool)>[
                (_sourceController, 'Lead source', false),
                (_sanctionedLoadController, 'Sanctioned load (kW)', true),
                (_gstinController, 'GSTIN', false),
                (_notesController, 'Customer notes', false),
                (_plantController, 'Plant size (kW)', true),
                (_amountController, 'Final amount', true),
                (_paidController, 'Payment received', true),
                (_loanSanctionedController, 'Loan sanctioned', true),
                (_loanDisbursedController, 'Loan disbursed', true),
                (_refundPaidController, 'Refund paid', true),
                (_refundDateController, 'Refund date (YYYY-MM-DD)', false),
                (_refundModeController, 'Refund mode', false),
                (_refundRefController, 'Refund reference', false),
                (_invoiceRefController, 'Invoice reference', false),
                (_paymentDateController, 'Payment date (YYYY-MM-DD)', false),
                (_paymentRefController, 'Payment reference', false),
              ]) ...[
                const SizedBox(height: 14),
                if ([
                  _amountController,
                  _paidController,
                  _loanSanctionedController,
                  _loanDisbursedController,
                  _refundPaidController,
                ].contains(entry.$1))
                  CustomerMoneyField(
                    controller: entry.$1,
                    label: entry.$2,
                    enabled: !_loadingOpening && !_loadFailed && !_isLoading,
                  )
                else if (entry.$1 == _refundModeController)
                  DropdownButtonFormField<String>(
                    key: ValueKey('refund-mode-$_loadingOpening'),
                    initialValue:
                        [
                          'Bank Transfer',
                          'UPI',
                          'Cash',
                          'Cheque',
                          'Card',
                          'Other',
                        ].contains(_refundModeController.text)
                        ? _refundModeController.text
                        : 'Bank Transfer',
                    decoration: const InputDecoration(labelText: 'Refund mode'),
                    items:
                        [
                              'Bank Transfer',
                              'UPI',
                              'Cash',
                              'Cheque',
                              'Card',
                              'Other',
                            ]
                            .map(
                              (mode) => DropdownMenuItem(
                                value: mode,
                                child: Text(mode),
                              ),
                            )
                            .toList(),
                    onChanged: _loadingOpening || _isLoading
                        ? null
                        : (v) => _refundModeController.text = v!,
                  )
                else
                  TextFormField(
                    controller: entry.$1,
                    enabled: !_loadingOpening && !_loadFailed && !_isLoading,
                    decoration: InputDecoration(labelText: entry.$2),
                    keyboardType: entry.$3
                        ? const TextInputType.numberWithOptions(decimal: true)
                        : TextInputType.text,
                    validator: (v) {
                      if (entry.$3 &&
                          v != null &&
                          v.isNotEmpty &&
                          (double.tryParse(v) == null ||
                              !double.parse(v).isFinite ||
                              double.parse(v) < 0)) {
                        return 'Enter a valid non-negative number';
                      }
                      return null;
                    },
                  ),
              ],
              const SizedBox(height: 14),
              DropdownButtonFormField<String>(
                initialValue: _paymentMode,
                key: ValueKey('payment-$_paymentMode-$_loadingOpening'),
                decoration: const InputDecoration(labelText: 'Payment mode'),
                items:
                    ['Bank Transfer', 'UPI', 'Cash', 'Cheque', 'Card', 'Other']
                        .map((v) => DropdownMenuItem(value: v, child: Text(v)))
                        .toList(),
                onChanged: _loadingOpening || _isLoading
                    ? null
                    : (v) => setState(() => _paymentMode = v!),
              ),
              const SizedBox(height: 20),
              OpeningMoneySummary(
                contract: _amountController,
                payment: _paidController,
                loan: _loanDisbursedController,
                refund: _refundPaidController,
              ),
              const SizedBox(height: 20),
              // Status Dropdown
              Text(
                "ACCOUNT STATUS",
                style: AppTypography.badge(color: textSecondary),
              ),
              const SizedBox(height: 6),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                decoration: BoxDecoration(
                  color: surfaceColor,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: borderColor),
                ),
                child: DropdownButtonHideUnderline(
                  child: DropdownButton<String>(
                    value: _status,
                    isExpanded: true,
                    dropdownColor: cardBg,
                    items: ["Active", "Inactive"].map((s) {
                      return DropdownMenuItem<String>(
                        value: s,
                        child: Text(
                          s,
                          style: AppTypography.body(color: textPrimary),
                        ),
                      );
                    }).toList(),
                    onChanged: (val) {
                      if (val != null) setState(() => _status = val);
                    },
                  ),
                ),
              ),

              const SizedBox(height: 24),

              ElevatedButton(
                onPressed: _isLoading || _loadingOpening || _loadFailed
                    ? null
                    : _handleUpdate,
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.brandPrimary,
                  foregroundColor: Colors.black,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: _isLoading
                    ? const SizedBox(
                        height: 20,
                        width: 20,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.black,
                        ),
                      )
                    : Text(
                        "Save Customer Changes",
                        style: AppTypography.button(color: Colors.black),
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
